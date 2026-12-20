'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function setup() {
  const calls = [];
  const context = { Game: { time: 1 }, RESOURCE_ENERGY: 'energy', STRUCTURE_CONTAINER: 'container',
    FIND_CONSTRUCTION_SITES: 'sites', ERR_NOT_IN_RANGE: -9 };
  const modules = {
    energyCollection: { collect: () => false },
    activity: { recordResult: (c, action) => calls.push(action), travel: () => calls.push('travel') },
    upgradeBudget: { run: () => calls.push('upgrade') },
  };
  const fixtures = [
    ['utils', path.join(__dirname, '../src/utils.js')],
    ['role.builder', path.join(__dirname, '../src/role.builder.js')],
  ];
  for (const [name, filename] of fixtures) {
    const module = { exports: {} };
    vm.runInNewContext(fs.readFileSync(filename,'utf8'), { ...context, module, require: k => modules[k] });
    modules[name] = module.exports;
  }
  const targets = [30000,35000,105000].map((hits,i) => ({
    id: String(i), hits, hitsMax: 250000, store: { energy: 2000 },
  }));
  const utils = modules.utils;
  utils.sourceContainers = () => targets.slice(0,2);
  utils.controllerContainer = () => targets[2];
  utils.getEnergy = () => calls.push('fallback');
  const room = { controller: { my:true }, sites: [], find() { return this.sites; } };
  const creep = {
    room, memory: {}, store: { energy:50, getFreeCapacity() { return 50 - this.energy; } },
    pos: { findClosestByPath: sites => sites[0] }, repair: () => 0, withdraw: () => 0, build: () => 0,
    moveTo: (target, opts) => calls.push(opts.range),
  };
  return { targets, creep, room, utils, calls, run: () => modules['role.builder'].run(creep) };
}

test('hold a repair until 35%, preempt at 10%, and release finished and missing jobs', () => {
  const { targets, room, utils } = setup();
  assert.equal(utils.maintenanceTarget(room).id, '0');
  targets[0].hits = 80000;
  assert.equal(utils.maintenanceTarget(room,'0').id, '0');
  targets[1].hits = 25000;
  assert.equal(utils.maintenanceTarget(room,'0').id, '1');
  targets[0].hits = targets[1].hits = 87500;
  assert.equal(utils.maintenanceTarget(room,'0'), null);
  targets[2].hits = 50000;
  assert.equal(utils.maintenanceTarget(room,'missing').id, '2');
  room.controller.my = false;
  assert.equal(utils.maintenanceTarget(room), null);
});

test('repair, withdraw near occupied mining tiles, fallback and resume upgrades', () => {
  const { run, targets, creep, calls } = setup();
  creep.repair = () => -9;
  run();
  assert.equal(creep.memory.repairContainer, '0');
  creep.store.energy = 0;
  creep.withdraw = () => -9;
  run();
  targets[0].store.energy = 0;
  run();
  targets.forEach(t => { t.hits = 90000; });
  creep.store.energy = 50;
  run();
  assert.deepEqual(calls, ['repair','travel',3,'withdraw','travel',1,'fallback','upgrade']);
  assert.equal(creep.memory.repairContainer, undefined);
});

test('construction stays first except for critical decay, and new containers retain priority', () => {
  const { run, room, targets, calls } = setup();
  room.sites.push({ structureType: 'road' });
  run();
  targets[0].hits = 24000;
  run();
  room.sites.push({ structureType: 'container' });
  run();
  assert.deepEqual(calls, ['build','repair','build']);
});

test('a fresh shield interrupts routine repairs without losing the container job', () => {
  const {run,room,creep,targets}=setup();
  creep.memory.repairContainer='0';
  targets[0].hits=50660;
  targets[1].hits=90000;
  room.fortRepair={id:'shield',hits:1};
  const ids=[];
  creep.repair=s=>ids.push(s.id);
  run();
  assert.equal(creep.memory.repairContainer,'0');
  room.fortRepair.hits=8000;
  run();
  room.fortRepair.hits=1;
  targets[0].hits=24000;
  run();
  assert.deepEqual(ids,['shield','0','0']);
});
