const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const moduleObject = { exports: {} };
const game = { time: 100 };
const diagnosticEvents = [];
const waits = [];
const context = {
  module: moduleObject,
  exports: moduleObject.exports,
  Game: game,
  RESOURCE_ENERGY: 'energy',
  FIND_SOURCES: 'sources',
  FIND_CONSTRUCTION_SITES: 'sites',
  FIND_MY_STRUCTURES: 'myStructures',
  FIND_DROPPED_RESOURCES: 'dropped',
  STRUCTURE_SPAWN: 'spawn',
  STRUCTURE_EXTENSION: 'extension',
  STRUCTURE_TOWER: 'tower',
  STRUCTURE_STORAGE: 'storage',
  WORK: 'work',
  OK: 0,
  ERR_NOT_IN_RANGE: -9,
  require(name) {
    if (name === 'activity') return { record(c,a,t,d,detail) { waits.push(detail); }, recordResult() {}, travel() {} };
    if (name === 'diagnostics') return { record(room, type, summary) { diagnosticEvents.push({ type, summary }); } };
    if (name === 'utils') {
      return {
        sourceContainers: room => room.sourceContainers || [],
        controllerContainer: room => room.controllerContainer || null,
      };
    }
    throw new Error('Unexpected module: ' + name);
  },
};
const filename = path.join(__dirname, '..', 'src', 'upgradeBudget.js');
vm.runInNewContext(fs.readFileSync(filename, 'utf8'), context, { filename });
const budget = moduleObject.exports;

function makeStore(energy, capacity) {
  return {
    energy,
    getCapacity() { return capacity; },
    getFreeCapacity() { return capacity - energy; },
  };
}

function makeRoom(sourceCount = 2, options = {}) {
  return {
    name: 'W1N1',
    memory: {},
    controller: {},
    energyAvailable: options.energyAvailable === undefined ? 550 : options.energyAvailable,
    energyCapacityAvailable: options.energyCapacityAvailable === undefined ? 550 : options.energyCapacityAvailable,
    sourceContainers: options.sourceContainers || [],
    controllerContainer: options.controllerContainer || null,
    structures: options.structures || [],
    dropped: options.dropped || [],
    find(type) {
      if (type === 'sources') return Array.from({ length: sourceCount }, (_, i) => ({ id: 's' + i }));
      if (type === 'myStructures') return this.structures;
      if (type === 'dropped') return this.dropped;
      return [];
    },
  };
}

function makeCreep(room, workParts, energy, result = 0) {
  return {
    room,
    body: Array.from({ length: workParts }, () => ({ type: 'work', hits: 100 })),
    store: { energy },
    calls: 0,
    moves: 0,
    upgradeController() { this.calls++; return result; },
    moveTo() { this.moves++; },
  };
}

test('balanced controller upgrade budget retains the ten-percent baseline', () => {
  const room = makeRoom(2);
  const summary = budget.getSummary(room);
  assert.equal(summary.estimatedIncomePerTick, 20);
  assert.equal(summary.budget, 2);
  assert.equal(summary.share, 0.1);
  assert.equal(summary.reason, 'balanced');
});

test('adaptive upgrade budget changes are recorded with the evidence behind the choice', () => {
  diagnosticEvents.length = 0;
  const room = makeRoom(2, {
    sourceContainers: [{ store: makeStore(3000, 4000) }],
    structures: [{ structureType: 'spawn', store: makeStore(100, 300) }],
  });
  budget.run(makeCreep(room, 1, 1));
  assert.equal(diagnosticEvents.length, 1);
  assert.equal(diagnosticEvents[0].type, 'upgrade-budget');
  assert.match(diagnosticEvents[0].summary, /10%/);
  assert.match(diagnosticEvents[0].summary, /source-container fill 75%/);

  game.time++;
  budget.run(makeCreep(room, 1, 1));
  assert.equal(diagnosticEvents.length, 1);
});

test('all upgraders share one room-wide per-tick energy cap', () => {
  const room = makeRoom(2);
  const first = makeCreep(room, 2, 2);
  const second = makeCreep(room, 1, 10);

  assert.equal(budget.run(first), true);
  second.memory = {role:'builder'};
  assert.equal(budget.run(second), false);
  assert.deepEqual(waits,['upgrade-budget']);
  assert.equal(first.calls, 1);
  assert.equal(second.calls, 0);
  assert.equal(room.memory.controllerUpgradeBudget.spent, 2);
});

test('upgrade budget resets on the next game tick', () => {
  const room = makeRoom(2);
  assert.equal(budget.run(makeCreep(room, 2, 2)), true);
  game.time++;
  const next = makeCreep(room, 1, 1);
  assert.equal(budget.run(next), true);
  assert.equal(room.memory.controllerUpgradeBudget.tick, game.time);
  assert.equal(room.memory.controllerUpgradeBudget.spent, 1);
});

test('out-of-range upgrade moves toward the controller without spending budget', () => {
  const room = makeRoom(2);
  const creep = makeCreep(room, 1, 10, -9);
  assert.equal(budget.run(creep), false);
  assert.equal(creep.moves, 1);
  assert.equal(room.memory.controllerUpgradeBudget.spent, 0);
});

test('one source receives a one-energy-per-tick baseline upgrade budget', () => {
  const room = makeRoom(1);
  assert.equal(budget.getSummary(room).budget, 1);
});

test('surplus with available delivery capacity retains the ten percent budget', () => {
  const room = makeRoom(2, {
    sourceContainers: [{ store: makeStore(3000, 4000) }],
    structures: [{ structureType: 'spawn', store: makeStore(100, 300) }],
  });
  const summary = budget.getSummary(room);
  assert.equal(summary.share, 0.1);
  assert.equal(summary.budget, 2);
  assert.equal(summary.reason, 'surplus-with-delivery-capacity');
});

test('surplus plus saturated delivery destinations retains the ten percent budget', () => {
  const room = makeRoom(2, {
    sourceContainers: [{ store: makeStore(4000, 4000) }],
    dropped: [{ resourceType: 'energy', amount: 1200 }],
    structures: [
      { structureType: 'spawn', store: makeStore(300, 300) },
      { structureType: 'extension', store: makeStore(250, 250) },
    ],
    controllerContainer: { store: makeStore(2000, 2000) },
  });
  const summary = budget.getSummary(room);
  assert.equal(summary.share, 0.1);
  assert.equal(summary.budget, 2);
  assert.equal(summary.reason, 'surplus-and-delivery-saturated');
  assert.equal(summary.deliveryFreeCapacity, 0);
  assert.equal(summary.deliveryCapacity, 2550);
});

test('low spawn reserves override surplus and reduce upgrading to five percent', () => {
  const room = makeRoom(2, {
    energyAvailable: 100,
    energyCapacityAvailable: 550,
    sourceContainers: [{ store: makeStore(4000, 4000) }],
    dropped: [{ resourceType: 'energy', amount: 1200 }],
    structures: [{ structureType: 'spawn', store: makeStore(0, 300) }],
  });
  const summary = budget.getSummary(room);
  assert.equal(summary.share, 0.05);
  assert.equal(summary.budget, 1);
  assert.equal(summary.reason, 'spawn-reserve-constrained');
});

test('surplus detection requires meaningful source-container or dropped-energy evidence', () => {
  const room = makeRoom(2, {
    sourceContainers: [{ store: makeStore(1000, 4000) }],
    dropped: [{ resourceType: 'energy', amount: 100 }],
    structures: [{ structureType: 'spawn', store: makeStore(100, 300) }],
  });
  assert.equal(budget.getSummary(room).share, 0.1);
});

test('the room-wide budget is selected once per tick and exposes its evidence', () => {
  const room = makeRoom(2, {
    sourceContainers: [{ store: makeStore(4000, 4000) }],
    structures: [{ structureType: 'spawn', store: makeStore(300, 300) }],
  });
  const creep = makeCreep(room, 2, 2);
  assert.equal(budget.run(creep), true);
  const summary = budget.getSummary(room);
  assert.equal(summary.share, 0.1);
  assert.equal(summary.reason, 'surplus-and-delivery-saturated');
  assert.equal(summary.sourceContainerRatio, 1);
  assert.equal(summary.spent, 2);
});

 test('construction policy retains ten percent unless downgrade is near', () => {
  const room = makeRoom(2, {
    sourceContainers: [{ store: makeStore(4000, 4000) }],
    structures: [{ structureType: 'spawn', store: makeStore(300, 300) }],
  });
  const find = room.find.bind(room);
  room.find = type => type === 'sites' ? [{ progress: 0, progressTotal: 5000 }] : find(type);
  room.controller.ticksToDowngrade = 9000;
  assert.equal(budget.calculateBudget(room).budget, 2);
  room.controller.ticksToDowngrade = 2000;
  assert.equal(budget.calculateBudget(room).budget, 8);
  room.controller.ticksToDowngrade = 9000;
  room.energyAvailable = 100;
  assert.equal(budget.calculateBudget(room).budget, 1);
});

test('only one designated helper adds work on saturated surplus without taking scheduled upgrade capacity',()=>{
 const room=makeRoom(2,{sourceContainers:[{store:makeStore(4000,4000)}],
   structures:[{structureType:'spawn',store:makeStore(300,300)}]});
 room.spareWork={upgrader:'helper'};
 const helper={...makeCreep(room,3,30),name:'helper'};
 assert.equal(budget.run(helper),true);
 assert.equal(budget.run(makeCreep(room,2,20)),true);
 assert.equal(budget.run(helper),false);
 assert.equal(budget.getSummary(room).spent,5);
 game.time++;
 room.energyAvailable=100;
 assert.equal(budget.run(helper),false);
});

test('RCL4 accumulates one energy per tick for a five WORK upgrader and clears credit on reserve constraint',()=>{
 const room=makeRoom(2,{sourceContainers:[{store:makeStore(4000,4000)}]});room.name='W19N23';room.controller={my:true,level:4,ticksToDowngrade:10000};
 const creep=makeCreep(room,5,50);
 for(let i=0;i<4;i++){game.time++;assert.equal(budget.run(creep),false);}
 game.time++;assert.equal(budget.run(creep),true);assert.equal(budget.getSummary(room).spent,5);
 game.time++;assert.equal(budget.run(creep),false);room.energyAvailable=100;game.time++;assert.equal(budget.run(creep),false);assert.equal(room.memory.controllerUpgradeBudget.credit,1);
});
test('RCL3 unused credit permits two full worker actions without exceeding cumulative allowance',()=>{
 const room=makeRoom(2,{sourceContainers:[{store:makeStore(4000,4000)}]});room.name='W19N23';room.controller={my:true,level:3,ticksToDowngrade:10000};
 game.time++;assert.equal(budget.run(makeCreep(room,5,50)),true);assert.equal(budget.run(makeCreep(room,5,50)),false);
 game.time++;assert.equal(budget.run(makeCreep(room,5,50)),true);assert.equal(budget.run(makeCreep(room,5,50)),true);assert.equal(budget.getSummary(room).spent,10);
});

test('healthy RCL3 surplus rush increases allowance only with protected reserves',()=>{
 const room=makeRoom(2,{sourceContainers:[{store:makeStore(4000,4000)}]});room.name='W19N23';room.controller={my:true,level:3,ticksToDowngrade:10000};room.memory.economicPolicy={state:'surplus',lastEvaluationTick:game.time,forecast:{reserve:0}};
 assert.equal(budget.calculateBudget(room).budget,12);room.dropped=[{resourceType:'energy',amount:5000}];assert.equal(budget.calculateBudget(room).budget,16);room.memory.economicPolicy.forecast.deliveryRisk=true;assert.equal(budget.calculateBudget(room).budget,8);room.energyAvailable=100;assert.equal(budget.calculateBudget(room).budget,1);
});

test('fresh measured forecast permits spending below fixed fill and protects replacement risk',()=>{
 const room=makeRoom(2,{energyAvailable:100,sourceContainers:[{store:makeStore(4000,4000)}]});
 room.memory.economicPolicy={state:'surplus',lastEvaluationTick:game.time,forecast:{reserve:0,rate:10,accessible:3000}};
 assert.equal(budget.calculateBudget(room).budget,2);
 room.memory.economicPolicy.forecast.deliveryRisk=true;assert.equal(budget.calculateBudget(room).budget,1);
 room.memory.economicPolicy.forecast.deliveryRisk=false;room.memory.economicPolicy.lastEvaluationTick-=11;
 assert.equal(budget.calculateBudget(room).budget,1);
});

test('RCL4 idle surplus restores baseline only with fresh healthy forecast and no construction',()=>{
 const room=makeRoom(2,{sourceContainers:[{store:makeStore(4000,4000)}],structures:[{structureType:'spawn',store:makeStore(300,300)}]});
 room.name='W19N23';room.controller={my:true,level:4,ticksToDowngrade:10000};
 room.memory.economicPolicy={state:'surplus',lastEvaluationTick:game.time,forecast:{reserve:0,rate:10,accessible:5000}};
 assert.equal(budget.calculateBudget(room).reason,'rcl4-idle-surplus');assert.equal(budget.calculateBudget(room).budget,2);
 const find=room.find.bind(room);room.find=type=>type==='sites'?[{progress:0,progressTotal:1000}]:find(type);
 assert.equal(budget.calculateBudget(room).budget,1);room.find=find;
 room.memory.economicPolicy.forecast.deliveryRisk=true;assert.equal(budget.calculateBudget(room).budget,1);
});
