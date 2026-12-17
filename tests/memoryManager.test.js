const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadManager(memory, game) {
  const module = { exports: {} };
  const context = {
    module, exports: module.exports, Memory: memory, Game: game,
    console: { log() {} },
  };
  const filename = path.join(__dirname, '..', 'src', 'memoryManager.js');
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), context, { filename });
  return module.exports;
}

test('memory manager trims oldest historical telemetry while preserving live state and latest layout', () => {
  const samples = Array.from({ length: 90 }, (_, tick) => ({ tick }));
  const events = Array.from({ length: 30 }, (_, tick) => ({ tick }));
  const tiles = Object.fromEntries(Array.from({ length: 210 }, (_, i) => [
    i + ':1', { hits: i + 1, lastSeen: i },
  ]));
  const built = Array.from({ length: 40 }, (_, tick) => ({ siteCreatedAt: tick }));
  const layout = { tick: 500, structures: [{ x: 10, y: 10, type: 'spawn' }] };
  const memory = {
    creeps: { worker: { role: 'hauler', home: 'W1N1', sourceId: 'source' } },
    rooms: { W1N1: {
      layout,
      economy: { samples },
      diagnostics: { events },
      traffic: { tiles },
      adaptiveRoads: { built },
      planner: { lastRun: 500 },
    } },
  };
  const manager = loadManager(memory, { time: 1000 });
  const state = manager.run();

  assert.equal(memory.rooms.W1N1.economy.samples.length, 60);
  assert.equal(memory.rooms.W1N1.economy.samples[0].tick, 30);
  assert.equal(memory.rooms.W1N1.diagnostics.events.length, 20);
  assert.equal(Object.keys(memory.rooms.W1N1.traffic.tiles).length, 200);
  assert.equal(memory.rooms.W1N1.adaptiveRoads.built.length, 30);
  assert.equal(memory.rooms.W1N1.layout, layout);
  assert.equal(memory.creeps.worker.role, 'hauler');
  assert.equal(memory.rooms.W1N1.planner.lastRun, 500);
  assert.equal(state.lastPruned, 60);
});

test('memory manager does not run more often than its interval unless forced', () => {
  const memory = { rooms: {} };
  const game = { time: 1000 };
  const manager = loadManager(memory, game);
  const first = manager.run();
  game.time = 1050;
  const second = manager.run();
  assert.equal(second.lastCheckTick, 1000);
  game.time = 1050;
  manager.run(true);
  assert.equal(memory.__memoryManager.lastCheckTick, 1050);
});

test('memory manager escalates retention when serialized memory exceeds the hard budget', () => {
  const padding = 'x'.repeat(1800 * 1024);
  const memory = {
    padding,
    rooms: { W1N1: {
      economy: { samples: Array.from({ length: 100 }, (_, tick) => ({ tick, payload: 'sample' })) },
      diagnostics: { events: Array.from({ length: 30 }, (_, tick) => ({ tick })) },
      traffic: { tiles: Object.fromEntries(Array.from({ length: 200 }, (_, i) => [
        i + ':1', { hits: i + 1, lastSeen: i },
      ])) },
      adaptiveRoads: { built: Array.from({ length: 30 }, (_, tick) => ({ tick })) },
    } },
  };
  const manager = loadManager(memory, { time: 5000 });
  manager.run();
  assert.equal(memory.rooms.W1N1.economy.samples.length, 10);
  assert.equal(memory.rooms.W1N1.diagnostics.events.length, 5);
  assert.equal(Object.keys(memory.rooms.W1N1.traffic.tiles).length, 75);
  assert.equal(memory.rooms.W1N1.adaptiveRoads.built.length, 10);
  assert.equal(memory.__memoryManager.lastAction, 'emergency history pruning');
});
