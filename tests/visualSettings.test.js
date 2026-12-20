const test=require('node:test');
const assert=require('node:assert/strict');
const {read,install}=require('../src/visualSettings');
test('defaults full and commands persist across installs',()=>{
 const memory={};const v=install(memory);
 assert.equal(read(memory).mode,'full');
 assert.equal(read(memory).opacity,0.45);
 v.simple();v.opacity(.4);v.overlay('arrows',false);
 assert.deepEqual(install(memory).status(),{mode:'simple',opacity:.4,overlays:{arrows:false}});
 v.off();assert.equal(read(memory).mode,'off');
 v.reset();assert.equal(read(memory).mode,'full');
});
test('opacity clamps and invalid inputs preserve settings',()=>{
 const memory={};const v=install(memory);
 v.opacity(2);assert.equal(read(memory).opacity,1);
 v.opacity(NaN);assert.equal(read(memory).opacity,1);
 v.opacity(-1);assert.equal(read(memory).opacity,0);
});
