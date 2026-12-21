const test=require('node:test');
const assert=require('node:assert/strict');
const {chooseLaneMove}=require('../src/layoutLanePolicy');
test('prefer matching direction but allow congestion relief',()=>{
 const a={remaining:5,directionMatch:true},b={remaining:5,directionMatch:false};
 assert.equal(chooseLaneMove([b,a]),a);
 assert.equal(chooseLaneMove([{...a,congestion:3},b]),b);
 assert.equal(chooseLaneMove([{...a,blocked:true},b]),b);
 assert.equal(chooseLaneMove([{...a,reserved:true}]),null);
});
