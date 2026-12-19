'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { minerArrivals } = require('../scripts/miner-arrivals');

function fixture() {
  const worker = { key:'minerA', role:'miner', action:'travel', fatigued:true };
  return {
    spawnRefills:[{ role:'miner', tick:100, cost:550 }],
    minerForecast:{ spawnTicks:18, cost:550, slots:[{ source:'east', roadTicks:1 }],
      switches:[{ source:'east', tick:120, noHarvestTicks:0 }] },
    layout:{ creepFrames:[{ tick:117, creeps:[] }, { tick:118, creeps:[worker] },
      { tick:119, creeps:[{ ...worker, fatigued:false }] },
      { tick:120, creeps:[{ ...worker, action:'harvest', targetId:'east' }] }] },
  };
}

test('measure accepted purchase through first harvest with fatigue separate from transit', () => {
  const report = minerArrivals(fixture());
  assert.deepEqual(report.observations, [{ source:'east', purchaseTick:100, firstHarvestTick:120,
    purchaseToHarvest:20, activeToHarvest:2, fatigue:1, minusRoadEstimate:1, noHarvestTicks:0 }]);
});

test('reject simultaneous births, existing miners, truncated data and unknown bodies', () => {
  for (const change of [
    r => r.layout.creepFrames.shift(),
    r => r.layout.creepFrames.splice(2,1),
    r => r.layout.creepFrames[1].creeps.push({ role:'miner', key:'second' }),
    r => r.layout.creepFrames[0].creeps.push({ role:'miner', key:'minerA' }),
    r => { r.spawnRefills[0].cost = 450; },
    r => r.spawnRefills.push({ ...r.spawnRefills[0] }),
    r => r.layout.creepFrames.push(r.layout.creepFrames[2]),
  ]) {
    const room = fixture();
    change(room);
    assert.deepEqual(minerArrivals(room).observations, []);
  }
  assert.equal(minerArrivals({}), null);
});
