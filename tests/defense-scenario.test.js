'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {compare,response}=require('../scripts/defense-scenario');
const layout={terrainMap:'0'.repeat(2500),structures:[{x:25,y:25,type:'spawn'},
  {x:24,y:22,type:'tower'}],controller:{x:22,y:25},sources:[{x:20,y:25}],sites:[],creeps:[]};
const input={minimumHits:10000,damagePerTick:300,surplus:12000};
test('all segments before exposed gates and no protection credited below budget',()=>{
  const initial=compare(layout,input);
  const exposed=require('../scripts/perimeter-transition').review(layout).proposal.stages[0].map(q=>q.x+','+q.y);
  const surplus=initial.shielded.floorEnergy;
  const a=compare(layout,{...input,surplus:surplus-1,exposed});
  assert.equal(a.shielded.weakestOuterTicks,null);
  assert.equal(a.shielded.extraEnergyPerExposed,0);
  const b=compare(layout,{...input,surplus:surplus+400,exposed});
  assert.equal(b.shielded.extraEnergyPerExposed,100);
  assert.equal(b.shielded.floorEnergy-b.baseline.floorEnergy,202);
  assert.equal(b.shielded.decayEnergyPer100-b.baseline.decayEnergyPer100,6);
  assert.equal(b.shielded.coreDelayTicks,34);
  assert.equal(b.shielded.weakestOuterTicks,34);
  assert.throws(()=>compare(layout,{...input,damagePerTick:0}));
  assert.equal(compare({...layout,terrainMap:'1'.repeat(2500)},input).status,'blocked');
});
test('urgent quiet repairs preserve 80% after spending and unknown stock fails closed',()=>{
  const s={breached:false,essentialThreat:false,quiet:true,urgent:true,energy:810,capacity:1000};
  assert.equal(response(s).allowRepair,true);
  for(const change of [{energy:809},{energy:null},{quiet:false},{urgent:false},{breached:true}])
    assert.equal(response({...s,...change}).allowRepair,false);
});
test('safe mode simulation requires both conditions',()=>{
  for(const breached of [true,false,undefined])for(const essentialThreat of [true,false,undefined])
    assert.equal(response({breached,essentialThreat}).simulateSafeMode,!!(breached&&essentialThreat));
});
