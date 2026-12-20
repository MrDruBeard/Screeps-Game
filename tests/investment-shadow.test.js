const test=require('node:test');
const assert=require('node:assert/strict');
const {review}=require('../scripts/investment-shadow');
function sample(){
  return {latestSampleTick:300, economyHistory:[100,200,300].map(tick=>({tick,droppedEnergy:tick})),
    energyFlow:{stocks:[{id:'s'}], windows:[100,200].map(start=>({start,end:start+100,
      observedTicks:100,sources:[{id:'s',comparable:true,harvestEstimate:1000,withdrawalEstimate:500}]}))},
    spawnRefills:[{tick:100,cost:400,status:'full'}], economicState:'surplus',
    spawnEnergyAvailable:800,spawnEnergyCapacity:800,workforce:{spawning:0,nearReplacement:0},
    controller:{ticksToDowngrade:20000},layout:{tick:310,sites:[]},
    defense:{enabled:true,tier:'routine',tick:310}};
}
test('shadow counts harvest once and assigns only the residual ceiling',()=>{
  const r=sample(), before=structuredClone(r);
  assert.deepEqual(review(r).ceiling,{horizon:100,defense:320,infrastructure:0,controller:480});
  assert.equal(review(r).risingDrops,true);
  assert.deepEqual(r,before);
  r.layout.sites.push({});
  assert.deepEqual(review(r).ceiling,{horizon:100,defense:240,infrastructure:240,controller:320});
});
test('shadow refuses gaps, duplicate sources, stale evidence and emergency risk',()=>{
  for(const change of [r=>r.energyFlow.windows[0].observedTicks--,r=>r.energyFlow.stocks.push({id:'s'}),
    r=>r.layout.tick++,r=>r.defense.tier='emergency',r=>r.controller.ticksToDowngrade=100,
    r=>r.workforce.nearReplacement++,r=>r.spawnEnergyAvailable--,r=>r.energyFlow.windows[1].sources[0].harvestEstimate=null]){
    const r=sample(); change(r); assert.equal(review(r).ceiling,null);
  }
  assert.equal(review({}).ceiling,null);
});
test('new purchase holds the projection without charging the prior interval',()=>{
  const r=sample(); r.spawnRefills.push({tick:300,cost:550,status:'full'});
  const result=review(r);
  assert.equal(result.observedSpawnCost,400);
  assert.equal(result.reason,'protect-reserves');
  assert.equal(result.ceiling,null);
});
