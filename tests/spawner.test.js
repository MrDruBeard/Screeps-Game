const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadSpawner(creeps = {}, events = [], game = { creeps, time: 100 }) {
  const module = { exports: {} };
  const context = {
    module,
    exports: module.exports,
    Game: game,
    WORK: 'work',
    CARRY: 'carry',
    MOVE: 'move',
    TOUGH: 'tough',
    RANGED_ATTACK: 'ranged_attack',
    RESOURCE_ENERGY: 'energy',
    FIND_MY_SPAWNS: 1,
    FIND_HOSTILE_CREEPS: 2,
    FIND_SOURCES: 3,
    FIND_CONSTRUCTION_SITES: 4,
    FIND_MY_STRUCTURES: 5,
    FIND_STRUCTURES: 6,
    OK: 0,
    BODYPART_COST: { work: 100, carry: 50, move: 50, tough: 10, ranged_attack: 150 },
    _: { filter: (collection, fn) => Object.values(collection).filter(fn) },
    require(name) {
      if (name === 'scoutPatrol' && game.patrol) return game.patrol;
      if (name === 'workforceDemand' && game.demand) return game.demand;
      if (name === 'roomDemand') return game.observer || require('../src/roomDemand');
      if (name === 'role.repairer') return { candidates: room => room.repair ? [room.repair] : [] };
      if (name === 'economicForecast') return { assess: room => ({ reserve: room.testReserve || 0 }) };
      if (name === 'utils') return { controllerContainer: () => null, maintenanceTarget: room => room.repair };
      if (name === 'diagnostics') return { record(room, type, summary) { events.push({ type, summary }); } };
      throw new Error('Unexpected module: ' + name);
    },
  };
  const filename = path.join(__dirname, '..', 'src', 'spawner.js');
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), context, { filename });
  return module.exports;
}

function creep(role, body, options = {}) {
  return Object.assign({
    memory: { home: 'W1N1', role },
    body: body.map(type => ({ type })),
    spawning: false,
    ticksToLive: 100,
  }, options);
}

test('upgraders use a one-WORK body so the shared energy cap is enforceable', () => {
  const spawner = loadSpawner();
  assert.equal(spawner.bodyUpgrader(300).join(','), 'work,carry,move');
  assert.equal(spawner.bodyUpgrader(150).length, 0);
});

test('builder workforce scales with active construction sites', () => {
  const spawner = loadSpawner();
  assert.equal(spawner.builderCount(0), 0);
  assert.equal(spawner.builderCount(2), 2);
  assert.equal(spawner.builderCount(4), 2);
  assert.equal(spawner.builderCount(5), 3);
  assert.equal(spawner.builderCount(5, true), 4);
  assert.deepEqual(Array.from(spawner.bodyBuilder(300)), ['work', 'work', 'carry', 'move']);
  assert.deepEqual(Array.from(spawner.bodyBuilder(200)), ['work', 'carry', 'move']);
  assert.deepEqual(Array.from(spawner.bodyBuilder(150)), []);
  assert.equal(spawner.upgraderCount(2), 2);
  assert.equal(spawner.upgraderCount(1), 1);
});

test('spawner fills builder demand before adding controller upgraders', () => {
  const miners = {
    miner1: creep('miner', ['work'], { memory: { home: 'W1N1', role: 'miner', sourceId: 's1' } }),
    miner2: creep('miner', ['work'], { memory: { home: 'W1N1', role: 'miner', sourceId: 's2' } }),
  };
  const hauler = creep('hauler', Array(10).fill('carry'));
  const gameCreeps = Object.assign({}, miners, { hauler, repairer1:creep('repairer',['work']), repairer2:creep('repairer',['work']) });
  const spawner = loadSpawner(gameCreeps);
  const room = { name: 'W1N1', energyCapacityAvailable: 800, energyAvailable: 300, memory: { dist: { s1: 10, s2: 10 } } };
  const sources = [{ id: 's1' }, { id: 's2' }];

  const shieldRoom = {...room, fortSite:true, energyAvailable:800, find:()=>[{}]};
  assert.equal(spawner.workloadBuilderCount([{}],shieldRoom),2);
  assert.equal(spawner.nextPlan(shieldRoom,{},sources,true,1).body.length,11);
  assert.equal(spawner.nextPlan({...shieldRoom,energyAvailable:400},{},sources,true,1).role,'builder');
  const builderPlan = spawner.nextPlan(room, {}, sources, true, 3);
  assert.equal(builderPlan.role, 'builder');
  assert.match(builderPlan.reason, /Construction workload/);
  assert.equal(builderPlan.body.length, 4); // 2 WORK + 1 CARRY + 1 MOVE at 300 energy

  gameCreeps.builder1 = creep('builder', ['work', 'carry', 'move']);
  gameCreeps.builder2 = creep('builder', ['work', 'carry', 'move']);
  const upgraderPlan = spawner.nextPlan(room, {}, sources, true, 3);
  assert.equal(upgraderPlan.role, 'upgrader');
  assert.match(upgraderPlan.reason, /upgrader count/);
  assert.equal(upgraderPlan.body.length, 3);
});


test('reserve defender is a low-cost ranged unit', () => {
  const spawner = loadSpawner();
  assert.deepEqual(Array.from(spawner.bodyDefender(300)), ['tough', 'ranged_attack', 'move']);
  assert.deepEqual(Array.from(spawner.bodyDefender(200)), []);
});

test('Safe Mode is simulated without activation when a hostile is close to a critical owned structure', () => {
  const spawner = loadSpawner();
  let activations = 0;
  const structure = { structureType: 'spawn', pos: { x: 10, y: 10 } };
  const room = {
    controller: {
      safeMode: 0,
      safeModeAvailable: 1,
      activateSafeMode() { activations++; return 0; },
    },
    find(type) { return type === 5 ? [structure] : []; },
  };
  const distant = { pos: { inRangeTo: () => false } };
  const nearby = { pos: { inRangeTo: (pos, range) => range === 5 } };
  assert.equal(spawner.simulateSafeMode(room, [distant]), false);
  assert.equal(activations, 0);
  assert.equal(spawner.simulateSafeMode(room, [nearby]), true);
  assert.equal(activations, 0);
});

test('spawner creates one reserve defender after essential pre-container roles are staffed', () => {
  const creeps = {};
  for (let i = 0; i < 4; i++) creeps['harvester' + i] = creep('harvester', ['work', 'carry', 'move']);
  for (let i = 0; i < 2; i++) creeps['upgrader' + i] = creep('upgrader', ['work', 'carry', 'move']);
  const spawner = loadSpawner(creeps);
  let spawned = null;
  const spawn = { spawning: false, spawnCreep(body, name, options) { spawned = { body, name, options }; return 0; } };
  const sources = [1, 2].map(id => ({ id: 's' + id, pos: { findInRange: () => [] } }));
  const room = {
    name: 'W1N1', energyCapacityAvailable: 300, energyAvailable: 210, memory: {},
    find(type) {
      if (type === 1) return [spawn];
      if (type === 2) return [];
      if (type === 3) return sources;
      if (type === 4) return [];
      return [];
    },
  };
  spawner.run(room);
  assert.ok(spawned);
  assert.deepEqual(Array.from(spawned.body), ['tough', 'ranged_attack', 'move']);
  assert.equal(spawned.options.memory.role, 'defender');
});

test('spawner records why a selected role is deferred and suppresses repeated identical events', () => {
  const events = [];
  const hauler = creep('hauler', ['carry']);
  const miner = creep('miner', ['work'], { memory: { home: 'W1N1', role: 'miner', sourceId: 's1' } });
  const spawner = loadSpawner({ hauler1: hauler, miner1: miner }, events);
  const spawn = { spawning: false, spawnCreep() { throw new Error('must not spawn an empty body'); } };
  const source = {
    id: 's1',
    pos: { findInRange: () => [{ structureType: 'container' }] },
  };
  const room = {
    name: 'W1N1',
    energyCapacityAvailable: 800,
    energyAvailable: 99,
    memory: { dist: { s1: 10 } },
    find(type) {
      if (type === 1) return [spawn];
      if (type === 2) return [];
      if (type === 3) return [source];
      if (type === 4) return [];
      return [];
    },
  };

  spawner.run(room);
  spawner.run(room);
  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'spawn-decision');
  assert.match(events[0].summary, /hauler/);
  assert.match(events[0].summary, /CARRY capacity/);
  assert.equal(room.memory.spawnDecisionTrace.key, 'empty-body:hauler');
});


test('pre-container setup prioritises harvesters, then builders, then upgraders', () => {
  const spawner = loadSpawner();
  const room = { name: 'W1N1', energyCapacityAvailable: 300, energyAvailable: 300, memory: {} };
  const sources = [{ id: 's1' }, { id: 's2' }];
  assert.equal(spawner.nextPlan(room, {}, sources, false, 2).role, 'harvester');
});


test('pre-container setup keeps one harvester per source and prioritises four builders', () => {
  const creeps = {
    harvester1: creep('harvester', ['work', 'carry', 'move']),
    harvester2: creep('harvester', ['work', 'carry', 'move']),
    builder1: creep('builder', ['work', 'carry', 'move']),
    builder2: creep('builder', ['work', 'carry', 'move']),
    builder3: creep('builder', ['work', 'carry', 'move']),
    upgrader1: creep('upgrader', ['work', 'carry', 'move']),
    upgrader2: creep('upgrader', ['work', 'carry', 'move']),
  };
  const spawner = loadSpawner(creeps);
  const room = { name: 'W1N1', energyCapacityAvailable: 300, energyAvailable: 300, memory: {} };
  const plan = spawner.nextPlan(room, {}, [{ id: 's1' }, { id: 's2' }], false, 5);
  assert.equal(plan.role, 'builder');
  assert.deepEqual(Array.from(plan.body), ['work', 'work', 'carry', 'move']);
});

 test('surplus builder expansion is bounded and reserve guarded', () => {
  const spawner = loadSpawner();
  const room = { memory: { economicPolicy: { state: 'surplus' } }, energyAvailable: 800, energyCapacityAvailable: 800, controller: { ticksToDowngrade: 9000 } };
  const sites = [{ progressTotal: 20000, progress: 0 }];
  assert.equal(spawner.workloadBuilderCount(sites, room), 6);
  assert.equal(spawner.workloadBuilderCount([], room), 0);
  assert.equal(spawner.workloadBuilderCount([{ progressTotal: 20000, progress: 19000 }], room), 2);
  room.energyAvailable = 300;
  assert.equal(spawner.workloadBuilderCount(sites, room), 2);
  room.energyAvailable = 800;
  room.controller.ticksToDowngrade = 2000;
  assert.equal(spawner.workloadBuilderCount(sites, room), 2);
});

function refillFixture() {
  const game = { time: 100, creeps: {} };
  const spawn = { spawning: false, spawnCreep: () => 0 };
  const room = {
    name: 'W1N1', energyCapacityAvailable: 550, energyAvailable: 550, memory: {},
    find: type => type === 1 ? [spawn] : [],
  };
  const spawner = loadSpawner(game.creeps, [], game);
  function advance(available, skip = 1) {
    game.time += skip;
    room.energyAvailable = available;
    spawner.run(room);
  }
  return { room, game, spawn, spawner, advance };
}

test('refill observation survives a module reset and busy spawn without issuing another intent', () => {
  const { room, game, spawn, spawner, advance } = refillFixture();
  let calls = 0;
  spawn.spawnCreep = () => { calls++; return 0; };
  spawner.run(room);
  const row = room.memory.spawnRefills[0];
  assert.equal(row.cost, 400);
  assert.equal(row.role, 'harvester');
  spawn.spawning = true;
  advance(439);
  assert.equal(row.reserveTicks, null);
  advance(440);
  assert.equal(row.reserveTicks, 2);
  game.time++;
  room.energyAvailable = 550;
  loadSpawner(game.creeps, [], game).run(room);
  assert.equal(row.status, 'full');
  assert.equal(row.fullTicks, 3);
  assert.equal(calls, 1);
});

test('failed spawns are excluded and overlapping purchases cannot imply full refills', () => {
  const { room, spawn, spawner, advance } = refillFixture();
  spawn.spawnCreep = () => -6;
  spawner.run(room);
  assert.equal(room.memory.spawnRefills, undefined);
  spawn.spawnCreep = () => 0;
  for (let i = 0; i < 15; i++) advance(400);
  assert.equal(room.memory.spawnRefills.length, 12);
  assert.ok(room.memory.spawnRefills.slice(0, -1).every(r => r.status === 'overlap' && r.fullTicks === null));
  assert.equal(room.memory.spawnRefills.at(-1).status, 'tracking');
});

test('refill observations distinguish clock gaps, capacity changes and timeout', () => {
  for (const status of ['gap', 'invalidated', 'timeout']) {
    const { room, spawn, spawner, advance } = refillFixture();
    spawner.run(room);
    spawn.spawning = true;
    if (status === 'gap') advance(550, 2);
    if (status === 'invalidated') { room.energyCapacityAvailable = 600; advance(600); }
    if (status === 'timeout') for (let i = 0; i < 500; i++) advance(100);
    assert.equal(room.memory.spawnRefills[0].status, status);
    assert.equal(room.memory.spawnRefills[0].fullTicks, null);
  }
});

test('summary exports bounded spawn observations without arbitrary Memory fields', () => {
  const { buildSummary } = require('../scripts/backup-telemetry');
  const read = spawnRefills => buildSummary({ rooms: { W1N1: {
    economy: { samples: [{ tick: 300 }] }, spawnRefills,
  } } }, 'test', Buffer.alloc(0)).rooms[0].spawnRefills;
  assert.equal(read(undefined), null);
  const row = { tick: 100, lastTick: 120, before: 550, capacity: 550, cost: 200,
    status: 'full', role: 'upgrader', reserveTicks: 5, fullTicks: 20 };
  assert.deepEqual(read([null, { ...row, extra: 'private' }]), [row]);
  const output = read(Array(25).fill({ ...row, status: 'gap', role: 'unknown', reserveTicks: 200 }));
  assert.equal(output.length, 12);
  assert.equal(output[0].role, 'other');
  assert.equal(output[0].reserveTicks, null);
  assert.equal(output[0].fullTicks, null);
});

test('permanent repairer spawns without repair demand and respects replacement reserve', () => {
 const creeps = {
 miner: creep('miner',['work'],{memory:{home:'W1N1',role:'miner',sourceId:'s1'},ticksToLive:500}),
 hauler:creep('hauler',Array(5).fill('carry')),
 upgrader:creep('upgrader',['work']),defender:creep('defender',['move'])};
 const attempts=[];
 const spawn={spawnCreep(body,name,opts){attempts.push([body.join(','),opts.memory.role]);return 0;}};
 const source={id:'s1',pos:{findInRange:()=>[{}]}};
 const room={name:'W1N1',energyAvailable:400,energyCapacityAvailable:800,memory:{dist:{s1:10}},controller:{my:true,ticksToDowngrade:9000},find(type){return type===1?[spawn]:type===3?[source]:[];}};
 const bot=loadSpawner(creeps);
 room.testReserve=550;bot.run(room);assert.equal(attempts.length,0);
 room.testReserve=0;bot.run(room);assert.deepEqual(attempts,[['work,carry,move,work,carry,move','repairer']]);
 creeps.repairer=creep('repairer',['work']);bot.run(room);assert.equal(attempts.length,2);
 creeps.repairer2=creep('repairer',['work']);bot.run(room);assert.equal(attempts.length,2);
 delete creeps.miner;bot.run(room);assert.equal(attempts[2][1],'miner');
});


function pilot(longTTL = 80, shortTTL = 100, energy = 800) {
  const home = 'W19N23';
  const sources = ['5bbcabd39099fc012e634547', '5bbcabd39099fc012e634548']
    .map(id => ({ id, pos: { findInRange: () => [{}] } }));
  const worker = (role, ticksToLive = 500, slot) => creep(role,
    role === 'hauler' ? Array(9).fill('carry') : ['move'],
    { ticksToLive, memory: { home, role, sourceId: sources[slot]?.id } });
  const creeps = { long: worker('miner', longTTL, 0), short: worker('miner', shortTTL, 1),
    a: worker('hauler'), b: worker('hauler'), u: worker('upgrader'), v: worker('upgrader'),
    guard: worker('defender') };
  const events = [], attempts = [];
  const spawn = { spawnCreep(body, name, { memory }) {
    attempts.push({ role:memory.role, id:memory.sourceId, body:body.join(',') });
    return 0;
  } };
  const room = { name:home, energyAvailable:energy, energyCapacityAvailable:800,
    memory:{ dist:{ [sources[0].id]:17, [sources[1].id]:13 } },
    find(type) { return type === 1 ? [spawn] : type === 3 ? sources : []; } };
  const bot = loadSpawner(creeps, events);
  return { creeps, room, sources, spawn, events, run() { bot.run(room); return attempts[0]; } };
}

test('P10 opens each measured window inclusively and chooses the lower TTL', () => {
  assert.equal(pilot(81,61).run(), undefined);
  for (const [long,short,index] of [[80,61,0],[81,60,1],[75,54,1],[51,55,0]]) {
    const p = pilot(long,short);
    assert.deepEqual(p.run(), { role:'miner', id:p.sources[index].id, body:'work,work,work,work,work,move' });
    assert.match(p.events.at(-1).summary, /Early miner replacement/);
  }
});

test('P10 requires a full pool and full body, retaining fallback at 50', () => {
  assert.equal(pilot(51,100,799).run(), undefined);
  const small = pilot(80,100,500);
  small.room.energyCapacityAvailable = 500;
  assert.equal(small.run(), undefined);
  assert.equal(pilot(50,100,350).run().body, 'work,work,work,move');
  const missing = pilot(80,60,600);
  delete missing.creeps.long;
  assert.equal(missing.run().id, missing.sources[0].id);
});

test('P10 suppresses duplicate miners during spawn and travel, including after reset', () => {
  for (const spawning of [true,false]) {
    const p = pilot();
    p.creeps.next = { ...p.creeps.long, spawning, ticksToLive:spawning ? undefined : 1499 };
    assert.equal(p.run(), undefined);
    assert.equal(loadSpawner(p.creeps).nextPlan(p.room,p.spawn,p.sources,true,0), null);
  }
});

test('P10 yields to recovery, hauling, upgrading, defense and a busy spawn', () => {
  const recovery = pilot();
  delete recovery.creeps.a;
  delete recovery.creeps.b;
  assert.equal(recovery.run().role, 'harvester');
  for (const [key,role] of [['a','hauler'],['v','upgrader'],['guard','defender']]) {
    const p = pilot();
    delete p.creeps[key];
    if (role === 'upgrader') for (const k of Object.keys(p.creeps)) if (p.creeps[k].memory.role === 'upgrader') delete p.creeps[k];
    assert.equal(p.run().role, role);
  }
  const busy = pilot();
  busy.spawn.spawning = {};
  assert.equal(busy.run(), undefined);
});

test('offline shadow compares real workforce summaries with nextPlan without changing Memory', () => {
  const { roomDemand, comparePlan } = require('../scripts/room-demand');
  const sources = [{ id: 's1', pos: { inRangeTo: () => true } }];
  const room = { name: 'W1N1', energyAvailable: 800, energyCapacityAvailable: 800,
    memory: { dist: { s1: 10 } }, find: () => sources };
  const miners = creep('miner', Array(5).fill('work'),
    { memory: { role: 'miner', home: room.name, sourceId: 's1' } });
  const hauler = creep('hauler', Array(5).fill('carry'));
  const creeps = { miners, hauler, upgrader: creep('upgrader', ['work']) };
  const spawner = loadSpawner(creeps);
  const summary = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/workforceDemand.js'), 'utf8'), {
    module: summary, Game: { creeps }, WORK: 'work', CARRY: 'carry', FIND_SOURCES: 3,
    require: name => {
      assert.equal(name, 'utils');
      return { sourceContainers: () => [{ pos: {} }] };
    },
  });
  function check(expected, role) {
    const before = JSON.stringify([room.memory, creeps]);
    const legacy = spawner.nextPlan(room, {}, sources, true, 0);
    const shadow = roomDemand(room.name, ['s1'], summary.exports.getSummary(room));
    assert.equal(comparePlan(shadow, legacy), expected);
    assert.equal(shadow.assignment?.role, role);
    assert.equal(JSON.stringify([room.memory, creeps]), before);
  }
  check('agree');
  miners.body[0].hits = 0;
  check('shadow-only', 'miner');
  miners.ticksToLive = 50;
  check('agree', 'miner');
  creeps.successor = creep('miner', Array(5).fill('work'), { memory: miners.memory, spawning: true });
  check('agree');
  hauler.body[0].hits = 0;
  check('shadow-only', 'hauler');
  hauler.body.pop();
  check('agree', 'hauler');
});

function observedPilot(ttl = 100) {
  const p = pilot(ttl);
  const game = { creeps: p.creeps, time: 100, cpu: { bucket: 10000, limit: 20, getUsed: () => 5 } };
  for (const c of [p.creeps.long, p.creeps.short]) c.body = Array(5).fill({ type: 'work' });
  for (const source of p.sources) source.pos.inRangeTo = () => true;
  const demand = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/workforceDemand.js'), 'utf8'), {
    module: demand, Game: game, WORK: 'work', CARRY: 'carry', FIND_SOURCES: 3,
    require: () => ({ sourceContainers: () => [{ pos: {} }] }),
  });
  game.demand = demand.exports;
  const observe = (tick = game.time) => {
    const sample = { tick, workforceDemand: demand.exports.getSummary(p.room) };
    p.room.memory.economy = { lastSampleTick: tick, samples: [sample] };
    const before = JSON.stringify(sample);
    const attempts = [];
    p.spawn.spawnCreep = (body, name, options) => { attempts.push(options.memory); return 0; };
    loadSpawner(p.creeps, p.events, game).run(p.room);
    assert.equal(JSON.stringify(sample), before);
    assert.ok(attempts.length <= 1);
    return attempts[0];
  };
  return { ...p, game, observe, last: () => p.room.memory.demandShadow?.at(-1) };
}

test('shadow cannot displace early replacement, duplicate a successor or fill a partial miner slot', () => {
  const early = observedPilot(80);
  const intent = early.observe();
  assert.equal(intent.sourceId, early.sources[0].id);
  assert.equal(intent.earlyReplacement, undefined);
  assert.equal(early.last().guard, 'early-replacement');
  assert.equal(early.last().comparison, 'legacy-only');
  const successor = observedPilot(50);
  successor.creeps.next = { ...successor.creeps.long, spawning: true };
  assert.equal(successor.observe(), undefined);
  assert.equal(successor.last().comparison, 'agree');
  const partial = observedPilot();
  partial.creeps.long.body.pop();
  assert.equal(partial.observe(), undefined);
  assert.equal(partial.last().guard, 'unconfirmed');
  delete partial.creeps.a;
  partial.game.time += 100;
  assert.equal(partial.observe().role, 'hauler');
  assert.equal(partial.last().proposed, 'miner');
  assert.equal(partial.last().guard, 'priority');
});

test('recovery, hostile response and busy spawn bypass the observer', () => {
  const recovery = observedPilot();
  delete recovery.creeps.a;
  delete recovery.creeps.b;
  delete recovery.creeps.long;
  assert.equal(recovery.observe().role, 'harvester');
  assert.equal(recovery.last(), undefined);
  const busy = observedPilot();
  busy.spawn.spawning = {};
  assert.equal(busy.observe(), undefined);
  assert.equal(busy.last(), undefined);
  const hostile = observedPilot();
  delete hostile.creeps.guard;
  const find = hostile.room.find;
  hostile.room.find = type => type === 2 ? [{}] : find(type);
  assert.equal(hostile.observe().role, 'defender');
  assert.equal(hostile.last(), undefined);
});

test('shadow skips stale and costly samples and isolates observer failures from spawning', () => {
  const p = observedPilot(80);
  assert.equal(p.observe(99).role, 'miner');
  assert.equal(p.last().guard, 'early-replacement');
  p.game.time++;
  p.game.cpu.bucket = 1999;
  assert.equal(p.observe().role, 'miner');
  p.game.cpu.bucket = 10000;
  p.game.cpu.getUsed = () => 14;
  assert.equal(p.observe().role, 'miner');
  assert.equal(p.last().tick, 100);
  p.game.cpu.getUsed = () => 1;
  p.game.observer = { assessPlan() { throw Error('synthetic failure'); } };
  assert.equal(p.observe().role, 'miner');
  assert.equal(p.last().tick, 100);
});

test('shadow retains one observation per sampled tick and exports only bounded categories', () => {
  const { buildSummary } = require('../scripts/backup-telemetry');
  const p = observedPilot();
  for (let i = 1; i <= 15; i++) {
    p.game.time = i * 100;
    p.observe();
    p.observe();
  }
  const rows = p.room.memory.demandShadow;
  assert.equal(rows.length, 12);
  assert.equal(rows[0].tick, 400);
  rows[0].privateData = 'secret';
  rows[1].guard = 'secret';
  rows[2].cpu = Infinity;
  const memory = { rooms: { W19N23: p.room.memory } };
  const exported = buildSummary(memory, 'test', Buffer.alloc(0)).rooms[0].demandShadow;
  assert.equal(exported.length, 10);
  assert.deepEqual(exported[0], { tick: 400, comparison: 'agree', guard: 'none', proposed: null, cpu: 0 });
});

test('off-sample request compares fresh demand then observes the right active creep during a busy spawn', () => {
  const p = observedPilot();
  delete p.creeps.a;
  assert.equal(p.observe(85).role, 'hauler');
  assert.equal(p.last().proposed, 'hauler');
  assert.equal(p.last().tick, 100);
  const row = p.room.memory.spawnRefills[0];
  assert.equal(row.activeAfter, undefined);
  p.spawn.spawning = {};
  const c = p.creeps.hauler_100 = creep('hauler',['carry'], {spawning:true});
  c.memory.home = p.room.name;
  p.game.time++;
  p.observe(85);
  assert.equal(row.activeAfter, undefined);
  c.spawning = false;
  c.memory.home = 'other';
  p.game.time++;
  p.observe(85);
  assert.equal(row.activeAfter, undefined);
  c.memory.home = p.room.name;
  p.game.time++;
  p.observe(85);
  p.game.time++;
  p.observe(85);
  assert.equal(row.activeAfter, 3);
  const { buildSummary } = require('../scripts/backup-telemetry');
  const report = buildSummary({rooms:{W19N23:p.room.memory}}, 'test', Buffer.alloc(0));
  assert.equal(report.rooms[0].spawnRefills[0].activeAfter, 3);
});

test('W19N23 uses flexible workers for construction and counts both worker generations',()=>{
 const p=pilot(300,300);
 const bot=loadSpawner(p.creeps);
 const next=()=>bot.nextPlan(p.room,p.spawn,p.sources,true,1);
 assert.equal(next().role,'worker');
 for(const role of ['builder','worker'])p.creeps[role]=creep(role,['work'],{memory:{home:p.room.name,role}});
 assert.equal(next(),null);
 p.creeps.worker.ticksToLive=49;
 assert.equal(next().role,'worker');
});

test('scout only consumes an attempt on accepted spawn and never preempts scheduled mining',()=>{
 const p=pilot(300,300);
 for(const key of ['a1','a2'])p.creeps[key]=creep('repairer',['work'],{memory:{home:p.room.name,role:'repairer'}});
 const game={time:200,creeps:p.creeps,patrol:{plan:()=>({role:'scout',body:['move'],memory:{target:'W18N23'}})}};
 const bot=loadSpawner(p.creeps,[],game);
 let role;
 p.spawn.spawnCreep=()=>-6;
 bot.run(p.room);
 assert.equal(p.room.memory.scoutAttempts,undefined);
 p.spawn.spawnCreep=(body,name,args)=>{role=args.memory.role;return 0;};
 bot.run(p.room);
 assert.equal(role,'scout');
 assert.equal(p.room.memory.scoutAttempts.W18N23,200);
 game.time++;
 p.creeps.long.ticksToLive=80;
 bot.run(p.room);
 assert.equal(role,'miner');
});

test('measured healthy surplus permits workforce expansion below full spawn energy',()=>{
 const bot=loadSpawner();const room={name:'W19N23',energyAvailable:400,energyCapacityAvailable:800,controller:{my:true,ticksToDowngrade:9000},memory:{economicPolicy:{state:'surplus',lastEvaluationTick:100,forecast:{reserve:0,rate:10,accessible:5000}}}};
 const sites=[{progressTotal:6000,progress:0}];
 assert.equal(bot.workloadBuilderCount(sites,room),6);assert.equal(bot.surplusWorkerTarget(room,100),6);
 room.memory.economicPolicy.forecast.deliveryRisk=true;
 assert.equal(bot.workloadBuilderCount(sites,room),2);assert.equal(bot.surplusWorkerTarget(room,100),0);
 room.memory.economicPolicy.forecast.deliveryRisk=false;room.memory.economicPolicy.lastEvaluationTick=89;
 assert.equal(bot.workloadBuilderCount(sites,room),2);assert.equal(bot.surplusWorkerTarget(room,100),0);
});
