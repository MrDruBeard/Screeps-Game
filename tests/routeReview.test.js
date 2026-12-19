const test=require('node:test');
const assert=require('node:assert/strict');
const {journeys,surplus}=require('../scripts/route-review');

function trip(){
  return ['pickup','travel','travel','idle','transfer','transfer','travel','pickup','idle'].map((action,tick)=>({
    tick,creeps:[{action,key:'a',role:'hauler',x:tick>2?2:1,y:1,cargoCapacity:100,
      cargoEnergy:[0,100,100,100,100,50,0,0,100][tick],fatigued:tick===1,
      detail:tick===3?'no-delivery':null,targetType:action==='transfer'?'container':'energy'}]}));
}
test('partial deliveries form one cycle, separating fatigue, waiting and movement',()=>{
 const frames=trip(), r=journeys([...frames,...frames]);
 assert.equal(r.routes.length,1);
 assert.deepEqual(r.routes[0],{from:'energy',to:'container',capacity:100,count:1,medianTicks:7,
   p90Ticks:7,totalTicks:7,firstDeliveryTicks:4,moved:1,fatigued:1,stationary:1,waiting:1});
 assert.equal(r.interrupted,1);
});
test('gaps, failed pickups, and worker changes cannot produce a complete trip',()=>{
 for(const edit of [f=>f.splice(3,1),f=>f[1].creeps[0].cargoEnergy=0,
   f=>f[4].creeps[0].key='b',f=>f[3].creeps[0].spawning=true]){
   const f=trip();edit(f);assert.equal(journeys(f).routes.length,0);
 }
 assert.equal(journeys([]).firstDeliveries,0);
});
function room(){
 return {layout:{tick:300,sites:[]},latestSampleTick:300,controller:{level:2,ticksToDowngrade:9000},
  workforceForecast:{review:'check-delivery-demand'},sourceContainerCapacity:4000,
  controllerUpgrade:{tick:299,remaining:6},economyHistory:[100,200,300].map(tick=>({
   tick,spawnEnergyAvailable:550,spawnEnergyCapacity:550,sourceContainerEnergy:4000,
   droppedEnergy:tick,logistics:{deliveryCapacity:{totalFree:1}}}))};
}
test('surplus trial is advisory, respects downgrade risk and gives construction priority',()=>{
 const r=room(),before=JSON.stringify(r);
 assert.equal(surplus(r).extraWork,1); assert.equal(JSON.stringify(r),before);
 r.layout.sites.push({progress:10,progressTotal:100});
 assert.equal(surplus(r).backlog,90); assert.equal(surplus(r).review,'review-builders');
 r.controller.ticksToDowngrade=2000;assert.equal(surplus(r).review,'protect-controller');
});
test('low reserves, missing evidence, max level or stale budgets suppress trial',()=>{
 for(const edit of [r=>r.economyHistory.pop(),r=>r.layout.tick--,r=>r.controller.level=8,
  r=>r.controllerUpgrade.tick--,r=>r.controllerUpgrade.remaining=0,r=>r.economyHistory[1].spawnEnergyAvailable=100,
  r=>r.economyHistory[0].droppedEnergy=500,r=>delete r.layout.sites]){
  const r=room();edit(r);assert.equal(surplus(r).extraWork,null);
 }
});
