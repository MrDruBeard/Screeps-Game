'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { compare } = require('../scripts/hybrid-road-preview');
test('planned route bonus changes ranking without changing input', () => {
  const candidates = [{x:1,y:2,score:340,hits:20},{x:2,y:2,score:310,hits:18}];
  const result = compare(candidates,[{x:2,y:2}],1);
  assert.equal(result.baseline[0].x,1);
  assert.equal(result.hybrid[0].x,2);
  assert.equal(candidates[1].hybridScore,undefined);
});
test('never adds unapproved tiles or exceeds budget', () => {
  assert.deepEqual(compare([], [{x:3,y:3}], 6), {baseline:[],hybrid:[]});
  assert.deepEqual(compare([{x:1,y:1,score:300,hits:8}],[],0),{baseline:[],hybrid:[]});
  assert.throws(()=>compare([],[],-1),RangeError);
});
