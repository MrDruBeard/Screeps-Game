const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('records successful creep actions with target and energy direction', () => {
  global.Game = { time: 42 };
  global.OK = 0;
  global.ERR_NOT_IN_RANGE = -9;
  const activity = require('../src/activity');
  const creep = { memory: {}, store: { energy: 50, getUsedCapacity: () => 50 } };
  const target = { id: 'target-1', pos: { x: 18, y: 22 }, structureType: 'storage',
    store: { getFreeCapacity: () => 100 } };
  activity.recordResult(creep, 'transfer', target, OK, 'creep_to_target');
  assert.deepEqual(creep.memory.__dashboardAction, {
    tick: 42, action: 'transfer', targetId: 'target-1',
    targetX: 18, targetY: 22, targetType: 'storage',
    direction: 'creep_to_target', detail: null, energyAmount: 50, energyAmountKind: 'estimated',
  });
});

test('records out-of-range actions as travel with the intended action', () => {
  global.Game = { time: 43 };
  global.OK = 0;
  global.ERR_NOT_IN_RANGE = -9;
  const activity = require('../src/activity');
  const creep = { memory: {} };
  const target = { id: 'source-1', pos: { x: 7, y: 9 } };
  activity.recordResult(creep, 'harvest', target, ERR_NOT_IN_RANGE, 'source_to_creep');
  assert.equal(creep.memory.__dashboardAction.action, 'travel');
  assert.equal(creep.memory.__dashboardAction.detail, 'harvest');
  assert.equal(creep.memory.__dashboardAction.targetX, 7);
  assert.equal(creep.memory.__dashboardAction.targetY, 9);
});

test('reporter captures creep positions and actions on consecutive game ticks', () => {
  const filename = path.join(__dirname, '..', 'src', 'reporter.js');
  const source = fs.readFileSync(filename, 'utf8');
  const module = { exports: {} };
  const game = { time: 100 };
  const constants = {
    FIND_STRUCTURES: 'structures', FIND_SOURCES: 'sources',
    FIND_MINERALS: 'minerals', FIND_CONSTRUCTION_SITES: 'sites',
    FIND_MY_CREEPS: 'creeps', TERRAIN_MASK_WALL: 1, TERRAIN_MASK_SWAMP: 2,
  };
  const context = {
    module, exports: module.exports, Game: game, global: {},
    RESOURCE_ENERGY: 'energy', ...constants,
    require: () => ({}),
  };
  vm.runInNewContext(source, context, { filename });
  const creep = {
    id: 'creep-1', pos: { x: 10, y: 11, roomName: 'W1N1' },
    memory: { role: 'hauler', __dashboardAction: {
      tick: 100, action: 'transfer', targetId: 'spawn-1',
      targetX: 12, targetY: 11, direction: 'creep_to_target',
      energyAmount: 37, energyAmountKind: 'estimated',
    } },
  };
  const room = {
    name: 'W1N1', memory: {}, controller: { pos: { x: 25, y: 25 } },
    find(type) {
      return ({ structures: [], sources: [], minerals: [], sites: [], creeps: [creep] })[type] || [];
    },
    getTerrain() { return { get: () => 0 }; },
  };
  module.exports.captureRoomLayout(room);
  game.time = 101;
  creep.pos.x = 11;
  creep.memory.__dashboardAction = { tick: 101, action: 'travel', detail: 'transfer', targetX: 12, targetY: 11 };
  module.exports.captureRoomLayout(room);
  room.name='W19N23';
  room.fortSite=true;
  const find=room.find;
  room.find=k=>k==='sites'?[{pos:{x:25,y:17},structureType:'rampart',progress:0,progressTotal:1}]:find(k);
  game.time=102;
  module.exports.captureRoomLayout(room);
  assert.equal(room.memory.layout.sites[0].type,'rampart');
  assert.deepEqual(Array.from(room.memory.layout.creepFrames, frame => frame.tick), [100, 101, 102]);
  assert.equal(room.memory.layout.creepFrames[0].creeps[0][4], 'transfer');
  assert.equal(room.memory.layout.creepFrames[0].creeps[0][7], 12);
  assert.equal(room.memory.layout.creepFrames[0].creeps[0][11], 37);
  assert.equal(room.memory.layout.creepFrames[0].creeps[0][12], 'estimated');
  assert.equal(room.memory.layout.creepFrames[1].creeps[0][4], 'travel');
  assert.equal(room.memory.layout.creepFrames[0].creeps[0].length, 16);
  assert.equal(room.memory.layout.creeps[0].x, 11);
  assert.equal(room.memory.layout.creeps[0].energyAmount, null);
});


test('records non-range action errors as blocked instead of idle', () => {
  global.Game = { time: 44 };
  global.OK = 0;
  global.ERR_NOT_IN_RANGE = -9;
  const activity = require('../src/activity');
  const creep = { memory: {} };
  const target = { id: 'container-1', pos: { x: 8, y: 12 }, structureType: 'container' };
  activity.recordResult(creep, 'withdraw', target, -8, 'target_to_creep');
  assert.deepEqual(creep.memory.__dashboardAction, {
    tick: 44, action: 'blocked', targetId: 'container-1',
    targetX: 8, targetY: 12, targetType: 'container',
    direction: null, detail: 'withdraw:-8', energyAmount: null, energyAmountKind: null,
  });
});

test('classifies controller, construction site and source targets for animation', () => {
  global.Game = { time: 45 };
  global.OK = 0;
  global.ERR_NOT_IN_RANGE = -9;
  const activity = require('../src/activity');
  const creep = { memory: {} };
  const controller = { id: 'controller-1', pos: { x: 25, y: 25 }, level: 3, ticksToDowngrade: 10000 };
  const site = { id: 'site-1', pos: { x: 12, y: 13 }, structureType: 'extension', progressTotal: 500 };
  const source = { id: 'source-1', pos: { x: 8, y: 9 }, energy: 1500, energyCapacity: 3000 };
  activity.recordResult(creep, 'upgrade', controller, OK, 'creep_to_target');
  assert.equal(creep.memory.__dashboardAction.targetType, 'controller');
  assert.equal(creep.memory.__dashboardAction.action, 'upgrade');
  activity.recordResult(creep, 'build', site, OK, 'creep_to_target');
  assert.equal(creep.memory.__dashboardAction.targetType, 'extension');
  assert.equal(creep.memory.__dashboardAction.action, 'build');
  activity.recordResult(creep, 'harvest', source, OK, 'source_to_creep');
  assert.equal(creep.memory.__dashboardAction.targetType, 'source');
});

test('idle counters distinguish continuous episodes, gaps and duplicate records',()=>{
 const activity=require('../src/activity'),creep={memory:{}};
 global.Game={time:100};activity.record(creep,'idle',null,null,'no-eligible-job');activity.record(creep,'idle',null,null,'no-eligible-job');
 Game.time=101;activity.record(creep,'idle',null,null,'budget');
 assert.deepEqual(creep.memory.__idleStats,{since:100,last:101,total:2,episodes:1,reason:'budget'});
 Game.time=102;activity.record(creep,'build');Game.time=103;activity.record(creep,'idle');
 assert.deepEqual(creep.memory.__idleStats,{since:103,last:103,total:3,episodes:2,reason:'unspecified'});
 Game.time=105;activity.record(creep,'idle');assert.equal(creep.memory.__idleStats.episodes,3);
});
