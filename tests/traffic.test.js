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
    console: { log() {} },
    FIND_SOURCES: 1,
    FIND_MINERALS: 2,
    FIND_STRUCTURES: 3,
    FIND_CONSTRUCTION_SITES: 4,
    LOOK_STRUCTURES: 5,
    LOOK_CONSTRUCTION_SITES: 6,
    TERRAIN_MASK_WALL: 1,
    STRUCTURE_ROAD: 'road',
    STRUCTURE_CONTAINER: 'container',
    STRUCTURE_RAMPART: 'rampart',
    STRUCTURE_SPAWN: 'spawn',
    STRUCTURE_EXTENSION: 'extension',
    STRUCTURE_TOWER: 'tower',
    STRUCTURE_STORAGE: 'storage',
    STRUCTURE_TERMINAL: 'terminal',
    STRUCTURE_LINK: 'link',
    OK: 0,
    _: { some: (items, fn) => items.some(fn) },
    ...extra,
  };
  const filename = path.join(__dirname, '..', 'src', 'traffic.js');
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), context, { filename });
  return module.exports;
}

function makeRoom(name = 'W1N1') {
  const structures = [];
  const sites = [];
  const room = {
    name,
    controller: { my: true, pos: { x: 25, y: 25 } },
    memory: {},
    structures,
    sites,
    find(type) {
      if (type === 1 || type === 2) return [];
      if (type === 3) return structures;
      if (type === 4) return sites;
      return [];
    },
    getTerrain() { return { get: () => 0 }; },
    lookForAt(look, x, y) {
      if (look === 5) return structures.filter(s => s.pos && s.pos.x === x && s.pos.y === y);
      if (look === 6) return sites.filter(s => s.pos && s.pos.x === x && s.pos.y === y);
      return [];
    },
    createConstructionSite(x, y, structureType) {
      if (typeof x === 'object') { structureType = y; y = x.y; x = x.x; }
      sites.push({ pos: { x, y }, structureType });
      return 0;
    },
  };
  return room;
}

function seedTraffic(room, tiles, totalMoves = 100) {
  room.memory.traffic = {
    totalMoves,
    lastDecay: 1,
    lastCandidateReport: 1,
    candidateHistory: {},
    tiles: Object.fromEntries(Object.entries(tiles).map(([key, hits]) =>
      [key, { hits, lastSeen: 1 }]))
  };
}

function seedConfidence(room, keys, samples = 3, lastSampleTick = 1000) {
  room.memory.traffic.candidateHistory = Object.fromEntries(keys.map(key => [key, {
    samples,
    firstSampleTick: lastSampleTick - (samples - 1) * 500,
    lastSampleTick,
  }]));
}

test('traffic counts movement onto a tile, not stationary ticks', () => {
  const room = makeRoom();
  const creep = { pos: { roomName: room.name, x: 10, y: 10 }, room, memory: {} };
  const game = { time: 1, rooms: { W1N1: room }, creeps: { c1: creep } };
  const traffic = loadTraffic(game);

  traffic.run();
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

test('new routes overtake inactive routes through stronger tile-level decay', () => {
  const room = makeRoom();
  seedTraffic(room, { '10:10': 80 }, 100);
  const creeps = {};
  const game = { time: 251, rooms: { W1N1: room }, creeps };
  const traffic = loadTraffic(game);

  traffic.run();
  assert.equal(Math.round(room.memory.traffic.tiles['10:10'].hits), 60);
  assert.equal(Math.round(room.memory.traffic.totalMoves), 95);

  for (let i = 0; i < 40; i++) {
    creeps['new-' + i] = {
      pos: { roomName: room.name, x: 19, y: 20 }, room,
      memory: { __trafficLastPos: { roomName: room.name, x: 18, y: 20 } },
    };
  }
  traffic.run();
  assert.equal(room.memory.traffic.tiles['19:20'].hits, 40);

  game.time = 501;
  traffic.run();
  assert.equal(Math.round(room.memory.traffic.tiles['10:10'].hits), 45);
  assert.equal(Math.round(room.memory.traffic.tiles['19:20'].hits), 30);

  game.time = 502;
  Object.values(creeps).forEach(creep => { creep.pos = { roomName: room.name, x: 18, y: 20 }; });
  traffic.run();
  game.time = 503;
  Object.values(creeps).forEach(creep => { creep.pos = { roomName: room.name, x: 19, y: 20 }; });
  traffic.run();

  assert.equal(room.memory.traffic.tiles['19:20'].hits, 70);
  assert.ok(room.memory.traffic.tiles['19:20'].hits > room.memory.traffic.tiles['10:10'].hits);
});

test('traffic decision snapshots preserve candidate reasons and bounded decision history', () => {
  const room = makeRoom();
  room.structures.push({ structureType: 'spawn', pos: { x: 20, y: 20 } });
  seedTraffic(room, { '19:20': 30, '1:1': 2 }, 100);
  const game = { time: 500, rooms: { W1N1: room }, creeps: {} };
  const traffic = loadTraffic(game);

  assert.equal(traffic.recordCandidateSnapshot(room), true);
  const events = room.memory.traffic.decisionEvents;
  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'road_review');
  assert.equal(events[0].candidateCount, 1);
  assert.equal(events[0].leadingOptions[0].x, 19);
  assert.ok(events[0].leadingOptions[0].reason.includes('confidence'));
  assert.ok(events[0].deferredOptions.some(tile => tile.state === 'insufficient-evidence'));
  assert.equal(events[0].policy.tileDecayFactor, 0.75);
  assert.deepEqual(JSON.parse(JSON.stringify(room.memory.traffic.decayConfig)), {
    interval: 250, aggregateFactor: 0.95, tileFactor: 0.75,
  });

  for (let index = 1; index <= 50; index++) {
    game.time = 500 + index * 500;
    traffic.recordCandidateSnapshot(room);
  }
  assert.equal(room.memory.traffic.decisionEvents.length, 48);
});

test('road construction decisions record created sites and capacity policy', () => {
  const room = makeRoom();
  room.structures.push({ structureType: 'spawn', pos: { x: 20, y: 20 } });
  seedTraffic(room, { '19:20': 60 }, 300);
  seedConfidence(room, ['19:20'], 2, 1000);
  const game = { time: 1000, rooms: { W1N1: room }, creeps: {}, constructionSites: {} };
  const traffic = loadTraffic(game);

  traffic.planAdaptiveRoads(room);
  const event = room.memory.traffic.decisionEvents[0];
  assert.equal(event.type, 'road_construction');
  assert.equal(event.status, 'sites_created');
  assert.deepEqual(JSON.parse(JSON.stringify(event.created)), [{
    x: 19, y: 20, score: 660, hits: 60, share: 0.2, confidenceSamples: 2,
  }]);
  assert.equal(event.limits.maxPendingGlobally, 8);
});

test('road candidates require repeated movement, valid tiles, and infrastructure connectivity', () => {
  const room = makeRoom();
  room.structures.push(
    { structureType: 'road', pos: { x: 10, y: 10 } },
    { structureType: 'spawn', pos: { x: 20, y: 20 } }
  );
  seedTraffic(room, {
    '11:10': 30, // adjacent to existing road
    '19:20': 25, // adjacent to spawn
    '12:10': 20, // within two tiles of existing road
    '13:10': 7,  // below minimum
    '21:20': 10, // adjacent to spawn
  });
  const traffic = loadTraffic({ time: 1, rooms: { W1N1: room }, creeps: {} });
  const candidates = traffic.getRoadCandidates(room, 10);
  assert.equal(candidates.map(c => c.x + ':' + c.y).sort().join(','), '11:10,12:10,19:20,21:20');
});

test('road candidates protect miner work tiles and reject walls, occupied tiles, and sites', () => {
  const room = makeRoom();
  room.structures.push({ structureType: 'spawn', pos: { x: 20, y: 20 } });
  room.getTerrain = () => ({ get: (x, y) => x === 21 && y === 20 ? 1 : 0 });
  room.sites.push({ structureType: 'extension', pos: { x: 22, y: 20 } });
  room.structures.push({ structureType: 'extension', pos: { x: 23, y: 20 } });
  const miner = {
    room, pos: { roomName: room.name, x: 24, y: 20 }, memory: { role: 'miner' },
  };
  seedTraffic(room, {
    '21:20': 30, '22:20': 25, '23:20': 20, '24:20': 15, '19:20': 12,
  });
  const traffic = loadTraffic({ time: 1, rooms: { W1N1: room }, creeps: { miner } });
  const candidates = traffic.getRoadCandidates(room, 10);
  assert.equal(candidates.map(c => c.x + ':' + c.y).join(','), '19:20');
});


test('traffic decision snapshots classify approved, emerging, waiting, disconnected, blocked and pending tiles', () => {
  const room = makeRoom();
  room.structures.push(
    { structureType: 'spawn', pos: { x: 20, y: 20 } },
    { structureType: 'extension', pos: { x: 5, y: 5 } },
    { structureType: 'road', pos: { x: 31, y: 30 } }
  );
  room.sites.push(
    { structureType: 'container', pos: { x: 23, y: 20 } },
    { structureType: 'road', pos: { x: 30, y: 30 } }
  );
  seedTraffic(room, {
    '19:20': 60, '20:19': 40, '21:20': 50, '22:20': 50, '10:10': 50,
    '5:5': 50, '30:30': 50, '31:30': 50,
  }, 100);
  seedConfidence(room, ['19:20', '21:20'], 2, 1000);
  room.memory.traffic.candidateHistory['19:20'].firstSampleTick = 500;
  room.memory.traffic.candidateHistory['21:20'].samples = 1;
  room.memory.traffic.candidateHistory['21:20'].firstSampleTick = 1000;
  const game = { time: 1500, rooms: { W1N1: room }, creeps: {}, constructionSites: {} };
  const traffic = loadTraffic(game);

  assert.equal(traffic.recordCandidateSnapshot(room), true);
  const decisions = traffic.getDecisionTiles(room);
  const states = Object.fromEntries(decisions.map(tile => [tile.x + ':' + tile.y, tile.state]));
  assert.equal(states['19:20'], 'approved');
  assert.equal(states['20:19'], 'candidate');
  assert.equal(states['21:20'], 'approved');
  assert.equal(states['22:20'], 'candidate');
  assert.equal(states['10:10'], 'disconnected');
  assert.equal(states['5:5'], 'blocked');
  assert.equal(states['30:30'], 'pending');
  assert.equal(states['31:30'], 'built');
  assert.equal(room.memory.traffic.dashboardDecisionTiles.length, 8);
});

test('policy B accepts 0.35% share and two snapshots but rejects 0.34% share', () => {
  const room = makeRoom();
  room.structures.push({ structureType: 'spawn', pos: { x: 20, y: 20 } });
  seedTraffic(room, { '19:20': 35, '19:21': 34 }, 10000);
  seedConfidence(room, ['19:20', '19:21'], 2, 1000);
  const game = { time: 1000, rooms: { W1N1: room }, creeps: {}, constructionSites: {} };
  const traffic = loadTraffic(game);

  assert.equal(traffic.getApprovedRoadCandidates(room, 10).map(c => c.x + ':' + c.y).join(','), '19:20');
  assert.equal(traffic.planAdaptiveRoads(room), true);
  assert.equal(room.sites.length, 1);
});

test('adaptive construction respects per-interval, global, room, and pending-road limits', () => {
  const room = makeRoom();
  room.structures.push({ structureType: 'spawn', pos: { x: 20, y: 20 } });
  const roadKeys = ['19:20', '20:19', '21:20', '20:21'];
  seedTraffic(room, { '19:20': 60, '20:19': 55, '21:20': 50, '20:21': 45 }, 300);
  seedConfidence(room, roadKeys);
  const game = { time: 1000, rooms: { W1N1: room }, creeps: {}, constructionSites: {} };
  const traffic = loadTraffic(game);

  assert.equal(traffic.planAdaptiveRoads(room), true);
  assert.equal(room.sites.length, 3);
  assert.equal(room.memory.adaptiveRoads.totalSites, 3);
  assert.equal(traffic.planAdaptiveRoads(room), true);
  assert.equal(room.sites.length, 3);

  game.time = 1500;
  room.sites.length = 0;
  game.constructionSites = Object.fromEntries(Array.from({ length: 95 }, (_, i) => ['s' + i, {}]));
  assert.equal(traffic.planAdaptiveRoads(room), true);
  assert.equal(room.sites.length, 0);

  game.time = 2000;
  game.constructionSites = {};
  Object.keys(room.memory.traffic.candidateHistory).forEach(key => {
    room.memory.traffic.candidateHistory[key].lastSampleTick = game.time;
  });
  room.sites.length = 8;
  assert.equal(traffic.planAdaptiveRoads(room), true);
  assert.equal(room.sites.length, 8); // room-wide reserve is preserved

  game.time = 2500;
  room.sites.length = 0;
  for (let i = 0; i < 8; i++) room.sites.push({ structureType: 'road', pos: { x: i + 1, y: 1 } });
  assert.equal(traffic.planAdaptiveRoads(room), true);
  assert.equal(room.sites.length, 8); // eight pending road sites is the hard cap

});

test('adaptive road policy keeps the global pending-road ceiling at eight across rooms', () => {
  const room = makeRoom();
  room.structures.push({ structureType: 'spawn', pos: { x: 20, y: 20 } });
  seedTraffic(room, { '19:20': 60, '20:19': 55, '21:20': 50 }, 300);
  seedConfidence(room, ['19:20', '20:19', '21:20']);
  const constructionSites = Object.fromEntries(Array.from({ length: 7 }, (_, i) => [
    'global-road-' + i,
    { structureType: 'road' },
  ]));
  const game = {
    time: 1000, rooms: { W1N1: room }, creeps: {}, constructionSites,
  };
  const traffic = loadTraffic(game);

  assert.equal(traffic.planAdaptiveRoads(room), true);
  assert.equal(room.sites.length, 1);
  assert.equal(room.sites[0].structureType, 'road');
});

test('adaptive builder reserves capacity for sites created earlier in the same tick', () => {
  const room = makeRoom();
  room.structures.push({ structureType: 'spawn', pos: { x: 20, y: 20 } });
  for (let i = 0; i < 7; i++) room.sites.push({ structureType: 'road', pos: { x: i + 1, y: 1 } });
  seedTraffic(room, { '19:20': 60, '20:19': 55, '21:20': 50 }, 300);
  seedConfidence(room, ['19:20', '20:19', '21:20']);
  const game = { time: 1000, rooms: { W1N1: room }, creeps: {}, constructionSites: {} };
  const traffic = loadTraffic(game);

  assert.equal(traffic.planAdaptiveRoads(room), true);
  assert.equal(room.sites.length, 8);
});

test('adaptive road construction records build details and later outcome samples', () => {
  const room = makeRoom();
  room.structures.push({ structureType: 'spawn', pos: { x: 20, y: 20 } });
  seedTraffic(room, { '19:20': 60 }, 100);
  seedConfidence(room, ['19:20']);
  const game = { time: 1000, rooms: { W1N1: room }, creeps: {}, constructionSites: {} };
  const traffic = loadTraffic(game);

  traffic.planAdaptiveRoads(room);
  const record = room.memory.adaptiveRoads.built[0];
  assert.equal(record.trafficBefore, 60);
  assert.equal(record.siteCreatedAt, 1000);
  assert.equal(record.sampledAt, 0);

  room.sites.length = 0;
  room.structures.push({ structureType: 'road', pos: { x: 19, y: 20 }, hits: 4500, hitsMax: 5000 });
  room.memory.traffic.tiles['19:20'].hits = 18;
  game.time = 6000;
  traffic.planAdaptiveRoads(room);
  assert.equal(record.trafficAfter, 18);
  assert.equal(record.roadExistsAtSample, true);
  assert.equal(record.completedAt, 6000);
  assert.equal(record.roadHits, 4500);
});

test('heatmap draws observed movement counts as room visuals', () => {
  const room = makeRoom();
  seedTraffic(room, { '10:10': 8, '11:10': 20 }, 20);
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


test('heatmap shows a collecting indicator when no movement has been recorded yet', () => {
  const room = makeRoom();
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
  assert.equal(drawn.circles.length, 0);
  assert.equal(drawn.texts.length, 1);
  assert.equal(drawn.texts[0].value, 'Traffic: collecting movement data');
});


test('movement is attributed only to the owned destination room', () => {
  const owned = makeRoom('W1N1');
  const neutral = makeRoom('W1N2');
  neutral.controller.my = false;
  const creep = { pos: { roomName: owned.name, x: 10, y: 10 }, room: owned, memory: {} };
  const game = { time: 1, rooms: { W1N1: owned, W1N2: neutral }, creeps: { c1: creep } };
  const traffic = loadTraffic(game);

  traffic.run();
  creep.pos = { roomName: neutral.name, x: 11, y: 10 };
  creep.room = neutral;
  game.time++;
  traffic.run();
  assert.equal(owned.memory.traffic.totalMoves, 0);
  assert.equal(neutral.memory.traffic, undefined);

  creep.pos = { roomName: owned.name, x: 12, y: 10 };
  creep.room = owned;
  game.time++;
  traffic.run();
  assert.equal(owned.memory.traffic.totalMoves, 1);
  assert.equal(owned.memory.traffic.tiles['12:10'].hits, 1);
});

test('road candidates expose score components and human-readable reasons', () => {
  const room = makeRoom();
  room.structures.push(
    { structureType: 'road', pos: { x: 10, y: 10 } },
    { structureType: 'spawn', pos: { x: 20, y: 20 } }
  );
  seedTraffic(room, { '11:10': 30, '19:20': 25 });
  const traffic = loadTraffic({ time: 1, rooms: { W1N1: room }, creeps: {} });
  const candidates = traffic.getRoadCandidates(room, 10);
  const roadAdjacent = candidates.find(c => c.x === 11 && c.y === 10);
  const spawnAdjacent = candidates.find(c => c.x === 19 && c.y === 20);

  assert.equal(roadAdjacent.trafficScore, 300);
  assert.equal(roadAdjacent.connectivityScore, 100);
  assert.equal(roadAdjacent.score, 400);
  assert.deepEqual(Array.from(roadAdjacent.reasons), ['repeated movement', 'adjacent to existing or pending road']);
  assert.equal(spawnAdjacent.trafficScore, 250);
  assert.equal(spawnAdjacent.connectivityScore, 60);
  assert.equal(spawnAdjacent.score, 310);
  assert.ok(spawnAdjacent.reasons.includes('adjacent to infrastructure'));
});


test('road outcomes are sampled in report-only mode on a bounded cadence', () => {
  const room = makeRoom();
  seedTraffic(room, { '19:20': 30 });
  room.memory.adaptiveRoads = {
    lastRun: 0,
    lastReport: 0,
    lastOutcomeSample: 0,
    totalSites: 1,
    built: [{
      x: 19, y: 20, siteCreatedAt: 1, trafficBefore: 30,
      sampledAt: 0, trafficAfter: null,
    }],
  };
  room.structures.push({
    structureType: 'road', pos: { x: 19, y: 20 }, hits: 4000, hitsMax: 5000,
  });
  room.memory.traffic.tiles['19:20'].hits = 18;
  const game = { time: 5001, rooms: { W1N1: room }, creeps: {} };
  const traffic = loadTraffic(game);

  assert.equal(traffic.sampleRoadOutcomes(room), true);
  const record = room.memory.adaptiveRoads.built[0];
  assert.equal(record.completedAt, 5001);
  assert.equal(record.trafficAfter, 18);
  assert.equal(record.roadExistsAtSample, true);
  assert.equal(record.roadHits, 4000);

  game.time = 5002;
  assert.equal(traffic.sampleRoadOutcomes(room), false);
  assert.equal(room.memory.adaptiveRoads.lastOutcomeSample, 5001);
});

test('candidate confidence requires repeated distinct snapshots and resets after a stale gap', () => {
  const room = makeRoom();
  room.structures.push({ structureType: 'spawn', pos: { x: 20, y: 20 } });
  seedTraffic(room, { '19:20': 30 });
  const game = { time: 500, rooms: { W1N1: room }, creeps: {} };
  const traffic = loadTraffic(game);

  assert.equal(traffic.recordCandidateSnapshot(room), true);
  assert.equal(room.memory.traffic.dashboardCandidates[0].confidenceSamples, 1);
  assert.equal(room.memory.traffic.dashboardCandidates[0].confidenceLabel, 'new');

  game.time = 1000;
  assert.equal(traffic.recordCandidateSnapshot(room), true);
  assert.equal(room.memory.traffic.dashboardCandidates[0].confidenceSamples, 2);
  assert.equal(room.memory.traffic.dashboardCandidates[0].confidenceLabel, 'emerging');

  game.time = 1500;
  assert.equal(traffic.recordCandidateSnapshot(room), true);
  assert.equal(room.memory.traffic.dashboardCandidates[0].confidenceSamples, 3);
  assert.equal(room.memory.traffic.dashboardCandidates[0].confidenceLabel, 'repeated');
  assert.equal(room.memory.traffic.dashboardCandidates[0].confidenceWindowTicks, 1000);

  game.time = 2000;
  assert.equal(traffic.recordCandidateSnapshot(room), true);
  assert.equal(room.memory.traffic.dashboardCandidates[0].confidenceSamples, 4);

  game.time = 3000;
  assert.equal(traffic.recordCandidateSnapshot(room), true);
  assert.equal(room.memory.traffic.dashboardCandidates[0].confidenceSamples, 1);
  assert.equal(room.memory.traffic.dashboardCandidates[0].confidenceLabel, 'new');
});

test('legacy traffic Memory gets a decision overlay immediately without consuming a confidence sample', () => {
  const room = makeRoom();
  room.structures.push({ structureType: 'spawn', pos: { x: 20, y: 20 } });
  seedTraffic(room, { '19:20': 30, '10:10': 20 }, 100);
  room.memory.traffic.lastDashboardSnapshot = 1400;
  room.memory.traffic.dashboardCandidates = [];
  const game = { time: 1500, rooms: { W1N1: room }, creeps: {} };
  const traffic = loadTraffic(game);

  assert.equal(traffic.recordCandidateSnapshot(room), true);
  assert.equal(room.memory.traffic.lastDashboardSnapshot, 1400);
  assert.ok(Array.isArray(room.memory.traffic.dashboardDecisionTiles));
  assert.equal(room.memory.traffic.dashboardDecisionTiles.length, 2);
  assert.equal(traffic.recordCandidateSnapshot(room), false);
});

test('candidate confidence snapshots are throttled and planned infrastructure stays separate', () => {
  const room = makeRoom();
  room.structures.push({ structureType: 'spawn', pos: { x: 20, y: 20 } });
  room.sites.push({ structureType: 'container', pos: { x: 11, y: 20 } });
  seedTraffic(room, { '19:20': 30 });
  const game = { time: 500, rooms: { W1N1: room }, creeps: {} };
  const traffic = loadTraffic(game);

  assert.equal(traffic.recordCandidateSnapshot(room), true);
  assert.equal(traffic.recordCandidateSnapshot(room), false);
  const summary = traffic.getSummary(room);
  assert.equal(summary.plannedInfrastructureSites, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(summary.plannedInfrastructure)), [
    { x: 11, y: 20, type: 'container' },
  ]);
  assert.equal(room.memory.traffic.dashboardCandidates[0].confidenceSamples, 1);
});

test('traffic summary exposes candidate freshness and road outcome counts', () => {
  const room = makeRoom();
  seedTraffic(room, { '19:20': 30 });
  room.memory.traffic.lastDashboardSnapshot = 450;
  room.memory.traffic.dashboardCandidates = [{ score: 360 }, { score: 300 }];
  room.memory.adaptiveRoads = {
    totalSites: 3,
    built: [
      { completedAt: 400, sampledAt: 500 },
      { completedAt: 450, sampledAt: 0 },
      { sampledAt: 0 },
    ],
  };
  const traffic = loadTraffic({ time: 600, rooms: { W1N1: room }, creeps: {} });
  const summary = traffic.getSummary(room);

  assert.equal(summary.candidateSampleTick, 450);
  assert.equal(summary.candidateSampleAge, 150);
  assert.equal(summary.candidateCount, 2);
  assert.equal(summary.candidateTopScore, 360);
  assert.equal(summary.roadSitesRecorded, 3);
  assert.equal(summary.roadsCompleted, 2);
  assert.equal(summary.roadOutcomePending, 2);
  assert.equal(summary.roadOutcomeSamples, 1);
});

 test('surplus road policy accelerates placement only with protected reserves', () => {
  const room = makeRoom();
  room.memory.economicPolicy = { state: 'surplus' };
  room.energyAvailable = room.energyCapacityAvailable = 550;
  room.controller.ticksToDowngrade = 9000;
  const traffic = loadTraffic({ time: 1000, rooms: { W1N1: room }, creeps: {} });
  assert.equal(traffic.roadPolicy(room).interval, 100);
  assert.equal(traffic.roadPolicy(room).batch, 6);
  assert.equal(traffic.roadPolicy(room).pending, 20);
  room.energyAvailable = 100;
  assert.equal(traffic.roadPolicy(room).pending, 8);
  room.energyAvailable = 550;
  room.controller.ticksToDowngrade = 2000;
  assert.equal(traffic.roadPolicy(room).interval, 500);
});

test('surplus samples every 100 ticks and pending roads connect candidates', () => {
  const room = makeRoom();
  room.memory.economicPolicy = {state:'surplus'};
  room.energyAvailable = room.energyCapacityAvailable = 550;
  room.controller.ticksToDowngrade = 9000;
  room.sites.push({structureType:'road',pos:{x:10,y:10}});
  seedTraffic(room, {'11:10':60},100);
  const game = {time:500,rooms:{W1N1:room},creeps:{},constructionSites:{}};
  const traffic = loadTraffic(game);
  assert.equal(traffic.recordCandidateSnapshot(room),true);
  assert.equal(traffic.getApprovedRoadCandidates(room,10).length,0);
  game.time=599;
  assert.equal(traffic.recordCandidateSnapshot(room),false);
  game.time=600;
  assert.equal(traffic.recordCandidateSnapshot(room),true);
  assert.equal(traffic.getApprovedRoadCandidates(room,10).length,1);
});

function surplusFixture() {
  const room = makeRoom();
  room.memory.economicPolicy = { state: 'surplus' };
  room.energyAvailable = room.energyCapacityAvailable = 550;
  room.controller.ticksToDowngrade = 9000;
  room.structures.push({ structureType: 'road', pos: { x: 10, y: 10 } });
  seedTraffic(room, { '11:10': 12 }, 8000);
  const game = { time: 500, rooms: { W1N1: room }, creeps: {}, constructionSites: {} };
  const traffic = loadTraffic(game);
  traffic.recordCandidateSnapshot(room);
  return { game, room, traffic, tile: room.memory.traffic.tiles['11:10'] };
}

test('surplus boundary requires a new visit and gates real placement on current reserves', () => {
  const { game, room, traffic, tile } = surplusFixture();
  game.time = 600;
  tile.lastSeen = 500;
  traffic.recordCandidateSnapshot(room);
  assert.equal(traffic.getApprovedRoadCandidates(room).length, 0);
  assert.equal(room.memory.traffic.dashboardDecisionTiles[0].state, 'emerging');
  game.time = 701;
  tile.lastSeen = 601;
  traffic.recordCandidateSnapshot(room);
  assert.equal(room.memory.traffic.dashboardDecisionTiles[0].state, 'approved');
  assert.equal(traffic.getApprovedRoadCandidates(room).length, 1);
  room.energyAvailable = 439;
  assert.equal(traffic.planAdaptiveRoads(room), false);
  assert.equal(room.sites.length, 0);
  room.energyAvailable = 550;
  assert.equal(traffic.planAdaptiveRoads(room), true);
  assert.equal(room.sites.length, 1);
});

test('surplus observations cannot supply normal confidence or survive a missed review', () => {
  const { game, room, traffic, tile } = surplusFixture();
  game.time = 700;
  tile.lastSeen = 699;
  traffic.recordCandidateSnapshot(room);
  assert.equal(traffic.getApprovedRoadCandidates(room).length, 0);
  game.time = 800;
  tile.lastSeen = 799;
  traffic.recordCandidateSnapshot(room);
  assert.equal(traffic.getApprovedRoadCandidates(room).length, 1);
  game.time = 900;
  assert.equal(traffic.getApprovedRoadCandidates(room).length, 0);
  room.memory.economicPolicy.state = 'normal';
  tile.hits = 32;
  game.time = 1300;
  traffic.recordCandidateSnapshot(room);
  assert.equal(traffic.getApprovedRoadCandidates(room).length, 0);
  game.time = 1800;
  traffic.recordCandidateSnapshot(room);
  assert.equal(traffic.getApprovedRoadCandidates(room).length, 1);
});

test('live plans distinguish paved gates, conflicts, core and sites without memory writes',()=>{
  const marks=[];
  class Visual {
    circle(x,y,o){marks.push([x,y,o.stroke||o.fill]);}
    rect(x,y,w,h,o){marks.push([x+0.4,y+0.4,o.stroke]);}
    text(t){marks.push(t);}
  }
  const traffic=loadTraffic({shard:{name:'shard3'}},{RoomVisual:Visual});
  const room={name:'W19N23',controller:{my:true},memory:Object.freeze({}),lookForAt:()=>[{structureType:'constructedWall'}],
    find:k=>k===3?[{pos:{x:44,y:20},structureType:'constructedWall'}]:[{pos:{x:3,y:4},structureType:'extension'}]};
  traffic.drawPlans(room);
  const has=(x,y,c)=>marks.some(m=>m[0]===x&&m[1]===y&&m[2]===c);
  assert.ok(has(47,22,'#bc91ff')&&has(47,22,'#50e2ff'));
  assert.ok(has(25,17,'#50e2ff')&&has(44,20,'#ff405e'));
  assert.ok(has(3,4,'#fcdc64')&&marks.includes('+'));
  marks.length=0;
  traffic.drawPlans({...room,name:'W1N1'});
  assert.ok(!has(47,22,'#50e2ff'));
});

test('one extra adjacent road requires two protected surplus samples and fresh movement',()=>{
 const room=makeRoom('W19N23');
 room.memory.economicPolicy={state:'surplus',forecast:{accessible:2200,reserve:0}};
 room.controller.level=3;
 room.energyAvailable=room.energyCapacityAvailable=550;
 room.controller.ticksToDowngrade=9000;
 room.structures.push({structureType:'road',pos:{x:10,y:10}});
 seedTraffic(room,{'11:10':6,'10:11':6,'12:10':6},7000);
 const game={time:500,shard:{name:'shard3'},rooms:{W19N23:room},creeps:{},constructionSites:{}};
 const traffic=loadTraffic(game);
 const review=t=>{
  game.time=t;
  room.memory.defensiveBudget={enabled:true,tick:t};
  traffic.recordCandidateSnapshot(room);
 };
 review(500);review(525);
 assert.equal(traffic.getApprovedRoadCandidates(room).length,0);
 for(const tile of Object.values(room.memory.traffic.tiles))tile.lastSeen=540;
 review(550);
 assert.equal(traffic.getApprovedRoadCandidates(room).length,0);
 for(const tile of Object.values(room.memory.traffic.tiles))tile.lastSeen=570;
 review(575);
 assert.equal(traffic.getApprovedRoadCandidates(room).length,2);
 room.memory.defensiveBudget.enabled=false;
 assert.equal(traffic.planAdaptiveRoads(room),false);
 room.memory.defensiveBudget.enabled=true;
 room.memory.defensiveObjective={tier:'emergency'};
 assert.equal(traffic.planAdaptiveRoads(room),false);
 delete room.memory.defensiveObjective;
 room.energyAvailable=549;
 assert.equal(traffic.planAdaptiveRoads(room),false);
 room.energyAvailable=550;
 assert.equal(traffic.planAdaptiveRoads(room),true);
 assert.equal(room.sites.length,1);
 assert.equal(traffic.roadPolicy(room).expand,undefined);
});

test('next-level footprints exclude adaptive roads and only the next tier gets a native preview',()=>{
 const room=makeRoom('W19N23');
 room.controller.level=3;
 const game={time:500,shard:{name:'shard3'},rooms:{W19N23:room},creeps:{}};
 const marks=[];
 class Visual {rect(x,y,w,h,o){marks.push([x+0.4,y+0.4,o.opacity]);}circle(){}text(){}}
 const traffic=loadTraffic(game,{RoomVisual:Visual});
 room.structures.push({structureType:'road',pos:{x:10,y:10}});
 seedTraffic(room,{'11:10':50},100);
 assert.equal(traffic.getRoadCandidates(room).length,1);
 room.memory.planner={core:[{level:4,x:11,y:10,type:'storage'},{level:3,x:12,y:10,type:'tower'}]};
 assert.equal(traffic.getRoadCandidates(room).length,0);
 traffic.drawPlans(room);
 assert.ok(marks.some(([x,y,a])=>x===11&&y===10&&a<0.11));
 assert.ok(!marks.some(([x,y])=>x===12&&y===10));
});

 test('adaptive pending road limits preserve recovery and scale with level',()=>{
 const room=makeRoom('W19N23');
 const traffic=loadTraffic({time:500,rooms:{W19N23:room},creeps:{}});
 room.controller.level=3; room.controller.ticksToDowngrade=9000;
 room.energyAvailable=room.energyCapacityAvailable=800;
 assert.deepEqual({...traffic.pendingRoadLimits(room)},{essential:4,optional:0});
 room.memory.economicPolicy={state:'surplus',forecast:{reserve:0}};
 assert.deepEqual({...traffic.pendingRoadLimits(room)},{essential:12,optional:4});
 room.controller.level=4;
 assert.deepEqual({...traffic.pendingRoadLimits(room)},{essential:24,optional:8});
 room.controller.level=7;
 assert.deepEqual({...traffic.pendingRoadLimits(room)},{essential:30,optional:10});
 room.memory.economicPolicy.forecast.deliveryRisk=true;
 assert.deepEqual({...traffic.pendingRoadLimits(room)},{essential:4,optional:0});
 });

test('weighted movement observations decay with tile visits',()=>{
 const room=makeRoom();
 const creep={pos:{roomName:room.name,x:10,y:10},memory:{role:'worker'},body:[{type:'work'},{type:'carry'},{type:'move'}],store:{getUsedCapacity:()=>50}};
 const game={time:1,rooms:{W1N1:room},creeps:{c:creep}};
 const traffic=loadTraffic(game);
 traffic.run();
 for(let i=0;i<4;i++){game.time++;creep.pos={roomName:room.name,x:11,y:10+i%2};traffic.run();}
 const tile=room.memory.traffic.tiles['11:10'];
 assert.equal(tile.bodyCrossings,6);assert.equal(tile.loadedCrossings,2);assert.equal(tile.weightedCrossings,4);
 game.time=251;traffic.run();
 assert.equal(tile.bodyCrossings,4.5);assert.equal(tile.loadedCrossings,1.5);assert.equal(tile.weightedCrossings,3);
});

test('stationary fatigue evidence does not inflate crossing counts',()=>{
 const room=makeRoom();const creep={pos:{roomName:room.name,x:10,y:10},memory:{},fatigue:0};
 const game={time:1,rooms:{W1N1:room},creeps:{c:creep}};const traffic=loadTraffic(game);traffic.run();
 game.time++;creep.pos={roomName:room.name,x:11,y:10};creep.fatigue=4;traffic.run();
 game.time++;creep.fatigue=0;traffic.run();game.time++;traffic.run();
 const tile=room.memory.traffic.tiles['11:10'];assert.equal(tile.hits,1);assert.equal(tile.stationaryTicks,2);assert.equal(tile.fatigueTicks,1);
});

test('only fresh travel intentions count as unfatigued travel delays',()=>{
 const room=makeRoom();const creep={pos:{roomName:room.name,x:10,y:10},memory:{},fatigue:0};
 const game={time:1,rooms:{W1N1:room},creeps:{c:creep}};const traffic=loadTraffic(game);traffic.run();
 game.time++;creep.pos={roomName:room.name,x:11,y:10};traffic.run();
 creep.memory.__dashboardAction={tick:2,action:'travel'};game.time++;traffic.run();
 creep.memory.__dashboardAction={tick:3,action:'upgrade'};game.time++;traffic.run();
 const tile=room.memory.traffic.tiles['11:10'];assert.equal(tile.stationaryTicks,2);assert.equal(tile.travelDelayTicks,1);assert.equal(tile.unfatiguedTravelDelayTicks,1);
});

test('travel destination arrivals count range entry once',()=>{
 const room=makeRoom();const creep={pos:{roomName:room.name,x:10,y:10},memory:{}};
 const game={time:1,rooms:{W1N1:room},creeps:{c:creep}};const traffic=loadTraffic(game);traffic.run();
 creep.memory.__dashboardAction={tick:1,action:'travel',targetX:12,targetY:10};game.time++;creep.pos={roomName:room.name,x:11,y:10};traffic.run();
 creep.memory.__dashboardAction.tick=2;game.time++;traffic.run();
 assert.equal(room.memory.traffic.destinations['12:10'].arrivals,1);
});

test('pending essential roads do not consume optional road quota',()=>{
 const traffic=loadTraffic({time:1});const sites=[{structureType:'road',pos:{x:10,y:10}},{structureType:'road',pos:{x:11,y:10}},{structureType:'extension',pos:{x:12,y:10}}];
 assert.deepEqual({...traffic.classifyPendingRoads(sites,{'10:10':true})},{essential:1,optional:1});
 assert.deepEqual({...traffic.classifyPendingRoads(sites)},{essential:0,optional:2});
});

function routeFixture(){
 const room=makeRoom('W19N23'),game={time:500,rooms:{W19N23:room},shard:{name:'shard3'},creeps:{},constructionSites:{}};
 const traffic=loadTraffic(game);
 Object.assign(room.controller,{level:3,ticksToDowngrade:9000});
 room.energyCapacityAvailable=room.energyAvailable=800;
 const missing=[{x:14,y:10},{x:15,y:10},{x:16,y:10}];
 room.memory={planner:{infrastructureVersion:1,core:[missing[0]],routeReview:{tick:500,version:2,
   routes:[{choices:[{mode:'existing',pending:[],missing}]}]}},
   economicPolicy:{state:'surplus',lastEvaluationTick:500,forecast:{accessible:4000,rate:10,reserve:0}},
   defensiveBudget:{tick:500,enabled:true}};
 return {traffic,game,room};
}
test('essential gaps respect projected footprints, site headroom and quota tags',()=>{
 const {traffic,game,room}=routeFixture();
 for(let i=0;i<94;i++)game.constructionSites[i]={structureType:'extension'};
 traffic.planAdaptiveRoads(room);
 assert.equal(room.sites.length,1);
 assert.equal(room.sites[0].pos.x,15);
 assert.equal(traffic.classifyPendingRoads(room.sites,room.memory.planner.essentialRoadSites).essential,1);
 assert.equal(room.memory.roadConstruction.balance,1);
 game.time++;
 room.memory.defensiveBudget.tick++;
 room.memory.economicPolicy.forecast.deliveryRisk=true;
 traffic.planAdaptiveRoads(room);
 assert.equal(room.memory.roadConstruction.balance,0);
});
test('stale forecasts, emergency, low CPU and exhausted reserves block new essential work',()=>{
 for(const stop of [
  (r,g)=>r.memory.economicPolicy.lastEvaluationTick-=11,
  r=>r.memory.defensiveObjective={tier:'emergency'},
  (r,g)=>g.cpu={bucket:100,limit:20,getUsed:()=>1},
  r=>r.energyAvailable--,
  r=>r.memory.economicPolicy.forecast.reserve=50,
  r=>r.memory.planner.routeReview.tick-=101,
  r=>{for(let i=0;i<12;i++){r.sites.push({structureType:'road',pos:{x:i,y:20}});
    (r.memory.planner.essentialRoadSites||={})[i+':20']=490;}}
 ]){
  const {traffic,game,room}=routeFixture();stop(room,game);
  const before=room.sites.length;traffic.planAdaptiveRoads(room);
  assert.equal(room.sites.length,before);
 }
});
test('matched travel legs compare elapsed time after a completed road, excluding pending sites',()=>{
 const {traffic,game,room}=routeFixture();
 const c=game.creeps.a={memory:{},body:[{type:'move'},{type:'work'}],pos:{roomName:room.name,x:10,y:10}};
 function trip(delay){
  c.pos={...c.pos,x:10};game.time+=2;traffic.run();
  for(const x of delay?[11,11,12]:[11,12]){
   c.memory.__dashboardAction={tick:game.time,action:'travel',targetX:13,targetY:10};
   c.pos={...c.pos,x};game.time++;traffic.run();
  }
 }
 room.sites.push({structureType:'road',pos:{x:11,y:10}});
 for(let i=0;i<3;i++)trip(true);
 room.structures.push(room.sites.pop());
 for(let i=0;i<3;i++)trip(false);
 const [row]=room.memory.traffic.journeys;
 assert.equal(row.before.mean,3);
 assert.equal(row.count,3);
 assert.equal(row.ticks/row.count,2);
 assert.equal(row.roads,1);
});

test('home shortcut connectivity requires completed infrastructure',()=>{
 const {traffic,room}=routeFixture();
 room.sites.push({structureType:'road',pos:{x:10,y:10}});
 seedTraffic(room,{'11:10':60},100);
 assert.equal(traffic.getRoadCandidates(room).length,0);
 room.structures.push(room.sites.pop());
 assert.equal(traffic.getRoadCandidates(room).length,1);
});

test('road overlay distinguishes purpose, approval, consideration and optional alternatives without changing Memory',()=>{
 const room=makeRoom(),marks=[];
 class Visual {
  rect(x,y,w,h,o){marks.push([x+.29,o.stroke,o.opacity]);}
  circle(x,y,o){marks.push([x,o.stroke,o.opacity]);}
  text(t){marks.push([t]);}
 }
 const game={time:100,shard:{name:'shard3'}},traffic=loadTraffic(game,{RoomVisual:Visual});
 const tile=x=>({x,y:12});
 room.memory.planner={core:[{...tile(6),level:5}],routeReview:{version:2,tick:99,routes:[
  {kind:'controller',choices:[{mode:'existing',missing:[2,3,4,5,6].map(tile)},{mode:'direct',missing:[tile(9)]}]}
 ]}};
 room.structures.push({structureType:'road',pos:tile(2)});
 room.sites.push({structureType:'road',pos:tile(3)});
 room.memory.traffic={lastDashboardSnapshot:100,dashboardDecisionTiles:
  ['approved','emerging','candidate','blocked'].map((state,i)=>({...tile([7,8,4,10][i]),state}))};
 const before=JSON.stringify(room.memory);
 const render=(mode,overlays={})=>{marks.length=0;traffic.drawPlans(room,{mode,opacity:.8,overlays});};
 const has=color=>marks.some(m=>m[1]===color);
 render('full',{roads:.5,roadAlternatives:false});
 assert.deepEqual(marks.filter(m=>m[1]==='#55eaff'),[[4,'#55eaff',.4],[5,'#55eaff',.4]]);
 assert.ok(marks.some(m=>m[0]==='C')&&marks.some(m=>m[0]==='+'));
 assert.ok(has('#79ff9e')&&has('#ffc45b')&&!has('#c0a3ff'));
 render('full',{roadAlternatives:true});assert.ok(has('#c0a3ff'));
 render('standard');assert.ok(has('#55eaff')&&has('#79ff9e')&&!has('#ffc45b'));
 render('full',{roads:false});assert.ok(!has('#55eaff')&&!has('#79ff9e'));
 render('simple');assert.equal(marks.length,0);
 game.cpu={bucket:500,limit:20,getUsed:()=>1};render('full');assert.equal(marks.length,0);
 delete game.cpu;game.time=601;render('full');assert.ok(!has('#55eaff')&&!has('#79ff9e'));
 assert.equal(JSON.stringify(room.memory),before);
});


test('default native view includes alternatives, keeps its key clear of corner panels and respects saved preferences',()=>{
 const room=makeRoom(),calls=[],memory={};
 const {read,install}=require('../src/visualSettings');
 const controls=install(memory);
 class Visual {
  circle(x,y,o){calls.push({x,y,...o});}
  text(text,x,y,o){calls.push({text,x,y,...o});}
 }
 const traffic=loadTraffic({time:50},{RoomVisual:Visual});
 room.memory.planner={routeReview:{version:2,tick:45,routes:[{choices:[
  {mode:'direct',missing:[{x:15,y:12}]},{mode:'bypass',missing:[{x:15,y:12},{x:16,y:12}]}
 ]}]}};
 const render=()=>{
  calls.length=0;
  traffic.drawPlans(room,read(memory));
  return calls.filter(c=>c.stroke==='#c0a3ff');
 };
 assert.equal(render().length,2);
 assert.deepEqual(memory,{});
 const keys=calls.filter(c=>c.text);
 assert.equal(keys.length,4);
 assert.ok(keys.every(c=>c.x>=18&&c.x<=31&&c.align==='center'));
 controls.overlay('roadAlternatives',false);assert.equal(render().length,0);
 controls.overlay('roadAlternatives',.5);assert.equal(render()[0].opacity,.475);
 controls.standard();assert.equal(render().length,0);
 controls.reset();assert.equal(render().length,2);
 controls.overlay('legend',0);render();assert.ok(!calls.some(c=>c.text));
});

test('perimeter replay isolates static marks and invalidates on damage, opacity or existing drawings',()=>{
 const room=makeRoom('W19N23'),game={time:500,shard:{name:'shard3'}};
 const imports=[],exports=[],live=[];
 let prior=0;
 class Visual {
  constructor(){this.calls=[];}
  rect(...a){this.calls.push(a);}
  circle(...a){this.calls.push(a);}
  text(t){live.push(t);this.calls.push(t);}
  getSize(){return prior+this.calls.length*80;}
  export(){exports.push(this.calls.slice());return JSON.stringify(this.calls);}
  import(data){imports.push(data);}
 }
 const traffic=loadTraffic(game,{RoomVisual:Visual});
 room.sites.push({pos:{x:10,y:12},structureType:'extension',progress:5,progressTotal:10});
 const run=(opacity=1)=>traffic.drawPlans(room,{mode:'full',opacity,overlays:{}});
 run();run();
 assert.equal(exports.length,1);assert.equal(imports.length,1);
 assert.ok(!exports[0].includes('+'));assert.equal(live.filter(t=>t==='+').length,2);
 room.structures.push({pos:{x:26,y:17},structureType:'road',hits:5000,hitsMax:5000});
 run();room.structures[0].hits=100;run();run(.4);
 assert.equal(exports.length,4);
 prior=80;run(.4);assert.equal(imports.length,1);assert.equal(exports.length,4);
 prior=500000;live.length=0;run();assert.equal(live.length,0);
});

test('construction bars, footprint labels, road health, delay and payback use bounded actual data',()=>{
 const room=makeRoom(),game={time:500,shard:{name:'shard3'}},calls=[];
 class Visual {
  rect(x,y,w,h,o){calls.push([o.fill,w]);}
  circle(){}
  text(t){calls.push([t]);}
 }
 const traffic=loadTraffic(game,{RoomVisual:Visual});
 room.controller.level=3;
 room.sites.push({structureType:'extension',pos:{x:10,y:12},progress:25,progressTotal:100});
 room.structures.push(...[20,30,68,90,99].map((hits,i)=>({pos:{x:10+i,y:10},hits,hitsMax:100,structureType:'road'})));
 room.memory.planner={core:[{x:20,y:20,type:'storage',level:4}],routeReview:{version:2,tick:500,routes:[
   {kind:'controller',x:25,y:25,choices:[{mode:'existing',completed:[510,514],missing:[]}],
    investment:{mode:'direct',investment:300,paybackTrips:90}}]}};
 room.memory.traffic={tiles:{'13:10':{hits:2,lastSeen:499},'14:10':{hits:6,lastSeen:495,unfatiguedTravelDelayTicks:4}}};
 const before=JSON.stringify(room.memory);
 traffic.drawPlans(room);
 assert.ok(calls.some(([c,w])=>c==='#60edbc'&&w===.2));
 for(const c of ['#ff405e','#ff933e','#fcdc64','#9ba8ba','#56ed96','ST4','delay','controller 25,25 · direct · est. 90 trips to repay'])
   assert.ok(calls.some(a=>a[0]===c),c);
 assert.equal(JSON.stringify(room.memory),before);
 game.time=1100;calls.length=0;traffic.drawPlans(room);
 assert.ok(!calls.some(([c])=>c==='delay'||c==='#9ba8ba'||String(c).includes('repay')));
 calls.length=0;game.cpu={getUsed:()=>1,limit:20,bucket:10000};traffic.drawPlans(room,undefined,0);
 assert.equal(calls.length,0);
});
