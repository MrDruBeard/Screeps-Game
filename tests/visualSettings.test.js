const test=require('node:test');
const assert=require('node:assert/strict');
const {read,install}=require('../src/visualSettings');
test('defaults full and commands persist across installs',()=>{
 const memory={};const v=install(memory);
 assert.equal(read(memory).mode,'full');
 assert.equal(read(memory).opacity,0.95);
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

test('specialist profiles persist, preserve opacity and reject unknown names',()=>{
 const memory={},v=install(memory);v.opacity(.7);v.profile('infrastructure');
 assert.equal(read(memory).overlays.arrows,false);assert.equal(read(memory).overlays.defense,true);assert.equal(read(memory).opacity,.7);
 v.profile('invalid');assert.equal(read(memory).overlays.defense,true);
 install(memory).profile('logistics');assert.equal(read(memory).overlays.logistics,true);assert.equal(read(memory).overlays.defense,false);
 v.profile('operational');assert.equal(read(memory).overlays.hud,true);assert.equal(read(memory).overlays.logistics,false);
});
