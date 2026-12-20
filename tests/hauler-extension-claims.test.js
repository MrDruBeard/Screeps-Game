'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../src/role.hauler.js'), 'utf8');

function fixture() {
  const game = { time:100 };
  const room = { name:'W19N23' };
  const structure = (id, structureType = 'extension', free = 50) =>
    ({ id, structureType, store:{ getFreeCapacity:() => free } });
  const targets = [structure('a'), structure('b')];
  function load() {
    const module = { exports:{} };
    vm.runInNewContext(source, {
      module, Game:game, RESOURCE_ENERGY:'energy', FIND_MY_STRUCTURES:1,
      STRUCTURE_SPAWN:'spawn', STRUCTURE_EXTENSION:'extension', STRUCTURE_TOWER:'tower',
      OK:0, ERR_NOT_IN_RANGE:-9,
      require(name) {
        if (name === 'utils') return { updateWorking:() => true, controllerContainer:r => r.cc };
        if (name === 'energyCollection') return { collect() { throw Error('unexpected collection'); } };
        if (name === 'activity') return { recordResult() {}, record() {}, travel() {} };
        throw Error(name);
      },
    });
    return module.exports;
  }
  let role = load();
  function send(energy = 100, result = 0) {
    let chosen = null;
    role.run({ room, memory:{}, store:{ energy },
      pos:{ findClosestByPath:(_, opts) => targets.find(opts.filter) },
      transfer(target) { chosen = target.id; return result; },
      moveTo(target) { assert.equal(target.id, chosen); },
    });
    return chosen;
  }
  return { game, room, targets, structure, send, reset() { role = load(); } };
}

test('only accepted energy counts, including multiple partial loads', () => {
  const {send} = fixture();
  assert.equal(send(100,-9), 'a');
  assert.equal(send(100,-8), 'a');
  assert.equal(send(20), 'a');
  assert.equal(send(29), 'a');
  assert.equal(send(100), 'a');
  assert.equal(send(), 'b');
  assert.equal(send(), null);
});

test('next tick, reset and a replacement structure release claims', () => {
  const f = fixture();
  assert.equal(f.send(), 'a');
  f.game.time++;
  assert.equal(f.send(), 'a');
  f.reset();
  assert.equal(f.send(), 'a');
  f.targets[0] = f.structure('new');
  assert.equal(f.send(), 'new');
});

test('other rooms, spawns and towers retain existing delivery behavior', () => {
  const f = fixture();
  f.room.name = 'W1N1';
  assert.equal(f.send(), 'a');
  assert.equal(f.send(), 'a');
  f.room.name = 'W19N23';
  for (const type of ['spawn','tower']) {
    f.targets[0] = f.structure(type, type);
    assert.equal(f.send(), type);
    assert.equal(f.send(), type);
  }
});

test('covered extensions fall through to controller and then storage', () => {
  const f = fixture();
  f.room.cc = f.structure('cc','container');
  f.room.storage = f.structure('store','storage');
  assert.equal(f.send(), 'a');
  assert.equal(f.send(), 'b');
  assert.equal(f.send(), 'cc');
  assert.equal(f.send(), 'cc');
  delete f.room.cc;
  assert.equal(f.send(), 'store');
});
