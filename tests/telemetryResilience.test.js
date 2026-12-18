const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('game-loop failure still attempts telemetry and rethrows the original error', () => {
  const filename = path.join(__dirname, '..', 'src', 'main.js');
  const source = fs.readFileSync(filename, 'utf8');
  const originalError = new Error('simulated creep task failure');
  const calls = [];
  const modules = {
    planner: { run() { calls.push('planner'); } },
    spawner: { run() { calls.push('spawner'); } },
    reporter: {
      run() { calls.push('reporter'); },
      recordLoopError(phase, error) { calls.push({ phase, error }); },
    },
    traffic: { run() { calls.push('traffic'); } },
    economy: { run() { calls.push('economy'); } },
    economicPolicy: { run() { calls.push('economicPolicy'); } },
    migrations: { run() { calls.push('migrations'); } },
    'role.harvester': { run() {} },
    'role.upgrader': { run() {} },
    'role.builder': { run() { throw originalError; } },
    'role.miner': { run() {} },
    'role.hauler': { run() {} },
    'role.defender': { run() {} },
  };
  const module = { exports: {} };
  const context = {
    module, exports: module.exports,
    require: name => modules[name],
    Memory: { creeps: {} },
    Game: {
      time: 123,
      rooms: {},
      creeps: { creep1: { memory: { role: 'builder' } } },
    },
    console: { log() {} },
  };
  vm.runInNewContext(source, context, { filename });
  assert.throws(() => module.exports.loop(), error => error === originalError);
  assert.ok(calls.includes('reporter'), 'reporter must run from the finally path');
  const recorded = calls.find(call => typeof call === 'object' && call.phase === 'creep role execution');
  assert.ok(recorded, 'the failed loop phase should be recorded');
  assert.equal(recorded.error, originalError);
  assert.equal(calls.filter(call => call === 'reporter').length, 1);
});

test('reporter records compact bounded loop errors in Memory', () => {
  const filename = path.join(__dirname, '..', 'src', 'reporter.js');
  const source = fs.readFileSync(filename, 'utf8');
  const module = { exports: {} };
  const memory = {};
  const context = {
    module, exports: module.exports, Memory: memory,
    Game: { time: 456 }, global: {},
    RESOURCE_ENERGY: 'energy',
    require: () => ({}),
    console: { log() {} },
  };
  vm.runInNewContext(source, context, { filename });
  for (let i = 0; i < 15; i++) {
    module.exports.recordLoopError('creep role execution', new Error('failure ' + i));
  }
  assert.equal(memory.telemetryErrors.length, 12);
  assert.equal(memory.telemetryErrors[0].message, 'failure 3');
  assert.equal(memory.telemetryErrors[11].message, 'failure 14');
  assert.equal(memory.telemetryErrors[11].tick, 456);
  assert.equal(memory.telemetryErrors[11].phase, 'creep role execution');
  assert.equal(Object.keys(memory.telemetryErrors[0]).sort().join(','), 'message,name,phase,tick');
});

test('module load failure persists after recovery and exports bounded diagnostics', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.js'), 'utf8');
  const module = { exports: {} };
  let fail = true;
  const error = new Error('x'.repeat(300));
  const context = { module, Memory: { creeps: {} }, Game: { time: 1, rooms: {}, creeps: {} },
    require(name) { if (fail && name === 'planner') throw error; return { run() {} }; } };
  vm.runInNewContext(source, context);
  assert.throws(() => module.exports.loop(), e => e === error);
  assert.equal(context.Memory.runtimeHeartbeat.lastFailure.phase, 'module loading: planner');
  fail = false; context.Game.time = 2; module.exports.loop();
  const h = context.Memory.runtimeHeartbeat;
  assert.equal(h.lastSuccess, 2); assert.equal(h.lastRecovery, 2);
  assert.equal(h.failureCount, 1); assert.equal(h.consecutiveFailures, 0);
  const summary = require('../scripts/backup-telemetry').buildSummary(context.Memory, 'test', Buffer.from('test'));
  assert.equal(summary.runtimeHeartbeat.lastFailure.message.length, 200);
  assert.equal(summary.runtimeHeartbeat.lastFailure.tick, 1);
});

test('utils and upgradeBudget load without a circular module reference', () => {
  const loading = new Set(); const cache = new Map();
  function load(name) {
    if (loading.has(name)) throw new Error('Circular reference to ' + name);
    if (cache.has(name)) return cache.get(name);
    if (!['utils', 'upgradeBudget'].includes(name)) return {};
    loading.add(name);
    const module = { exports: {} };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', name + '.js'), 'utf8'),
      { module, require: load, RESOURCE_ENERGY: 'energy' });
    loading.delete(name); cache.set(name, module.exports); return module.exports;
  }
  assert.doesNotThrow(() => load('utils'));
  assert.doesNotThrow(() => load('upgradeBudget'));
});
