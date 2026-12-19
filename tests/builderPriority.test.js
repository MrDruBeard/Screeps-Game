const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const moduleObject = { exports: {} };
const context = { module: moduleObject, STRUCTURE_CONTAINER: 'container',
  FIND_CONSTRUCTION_SITES: 'sites', ERR_NOT_IN_RANGE: -9,
  require(name) { return name === 'utils' ? { updateWorking: () => true } : { recordResult() {} }; }
};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/role.builder.js'),'utf8'),context);
const builder = moduleObject.exports;
const site = structureType => ({ structureType });
test('containers, capacity and roads take precedence in order', () => {
  const sites = ['wall','road','extension','container'].map(site);
  for (const expected of ['container','extension','road','wall']) {
    assert.equal(builder.prioritySites(sites)[0].structureType, expected);
    sites.splice(sites.findIndex(s => s.structureType === expected),1);
  }
});
test('unreachable preferred site falls back to reachable construction', () => {
  const road = site('road'), container = site('container');
  let built;
  builder.run({room:{find:()=>[container,road]},pos:{findClosestByPath:sites=>sites.includes(road)?road:null},build:s=>{built=s;return 0;}});
  assert.equal(built,road);
});
