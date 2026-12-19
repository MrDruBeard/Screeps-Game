const test = require('node:test');
const assert = require('node:assert/strict');
const { forecast } = require('../scripts/workforce-forecast');
function fixture() {
  return {latestSampleTick:300,spawnEnergyAvailable:550,spawnEnergyCapacity:550,
    sourceContainerEnergy:4000,sourceContainerCapacity:4000,droppedEnergy:100,
    workforceDemand:{miners:{sources:['a','b'].map(id=>({id,activeWork:3,nearReplacementWork:2,spawningWork:1,requiredWork:5}))},
      haulers:{activeCarry:10,nearReplacementCarry:5,spawningCarry:0,requiredCarry:15}},
    energyFlow:{windows:[100,200].map(start=>({start,end:start+100,observedTicks:100,sources:[{id:'a',harvestEstimate:1000},{id:'b',harvestEstimate:0}]}))},
    layout:{creepFrames:Array.from({length:200},(_,i)=>({tick:100+i,creeps:[{role:'hauler',action:'idle',detail:'no-delivery',cargoEnergy:50}]}))}};
}
test('turnover excludes expiring parts once and keeps sources separate',()=>{
  const room=fixture(), before=JSON.stringify(room), f=forecast(room);
  assert.deepEqual(f.miners.map(m=>m.estimatedEnergyPerTick),[10,0]);
  assert.deepEqual(f.miners[0].work,{availableNow:5,expiring:2,spawning:1,afterTurnover:4,baselineGap:1});
  assert.equal(f.carry.baselineGap,5);
  assert.equal(f.measuredCarryRequirement,null);
  assert.equal(f.review,'check-delivery-demand');
  assert.equal(JSON.stringify(room),before);
});
test('partial windows, missing data and stale samples stay unknown',()=>{
  assert.equal(forecast({}),null);
  const room=fixture();
  room.energyFlow.windows[0].observedTicks=99;
  assert.equal(forecast(room).miners[0].estimatedEnergyPerTick,null);
  room.latestSampleTick=400;
  assert.equal(forecast(room).completeTicks,0);
  room.workforceDemand.haulers.requiredCarry=null;
  assert.equal(forecast(room).carry.baselineGap,null);
});
test('do not flag low spawn energy, missing frames, empty workers or absent drops',()=>{
  for (const change of [r=>r.spawnEnergyAvailable=0,r=>r.layout.creepFrames.pop(),r=>r.droppedEnergy=0,
    r=>r.layout.creepFrames.forEach(f=>f.creeps[0].cargoEnergy=0)]) {
    const room=fixture();change(room);
    assert.equal(forecast(room).review,'insufficient-evidence');
  }
});
