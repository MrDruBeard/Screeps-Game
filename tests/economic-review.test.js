'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { economicReview } = require('../scripts/economic-review');

function room() {
  const tick = 1000;
  return {
    latestSampleTick:tick, spawnEnergyCapacity:550, spawnEnergyAvailable:550, sourceContainerCapacity:4000,
    economicState:'surplus', controller:{ level:2, ticksToDowngrade:9000 },
    controllerUpgrade:{ tick:999, remaining:6 }, surplusReview:{ backlog:0 },
    workforceForecast:{ tick, completeTicks:200, loadedWaitShare:0.9,
      miners:[{ estimatedEnergyPerTick:10, work:{ baselineGap:0 } }], carry:{ baselineGap:0 } },
    minerForecast:{ tick, slots:[{ review:'monitor', due:500 }] },
    haulReservations:{ observations:[{ tick, delivery:{ spawnUnserved:0 } }] },
    maintenance:{ layoutTick:tick, containers:[] },
    economyHistory:[800,900,1000].map(t => ({ tick:t, sourceContainerEnergy:4000,
      spawnEnergyAvailable:550, spawnEnergyCapacity:550, droppedEnergy:1200,
      logistics:{ deliveryCapacity:{ totalFree:0 } } })),
  };
}

test('emergency and replacement protection outrank discretionary work', () => {
  const r = room();
  r.spawnEnergyAvailable = 100;
  assert.equal(economicReview(r).proposal, 'recovery');
  r.spawnEnergyAvailable = 350;
  assert.equal(economicReview(r).proposal, 'stabilize');
  r.spawnEnergyAvailable = 550;
  r.minerForecast.slots[0].due = 80;
  assert.equal(economicReview(r).discretionary, 0);
  r.minerForecast.slots[0].due = 500;
  r.haulReservations.observations[0].delivery.spawnUnserved = 1;
  assert.equal(economicReview(r).proposal, 'stabilize');
});

test('a missing reading or stale economic evidence cannot authorize a proposal', () => {
  for (const change of [
    r => r.economyHistory.splice(1,1),
    r => { r.minerForecast = null; },
    r => { r.maintenance.layoutTick--; },
    r => { r.workforceForecast.loadedWaitShare = null; },
    r => { r.workforceForecast.miners[0].estimatedEnergyPerTick = null; },
    r => { r.controllerUpgrade.tick--; },
    r => { r.haulReservations = null; },
  ]) {
    const r = room();
    change(r);
    assert.equal(economicReview(r).proposal, 'observe');
  }
});

test('three strong stock samples are required even if the current room policy says surplus', () => {
  const r = room();
  assert.equal(economicReview(r).proposal, 'surplus-upgrading');
  r.economyHistory[1].spawnEnergyAvailable = 500;
  assert.equal(economicReview(r).proposal, 'balanced');
  r.economyHistory[1].spawnEnergyAvailable = 550;
  r.economicState = 'balanced growth';
  assert.equal(economicReview(r).discretionary, 0);
});

test('prefer infrastructure slightly, fully protect critical repairs and hold unused funds', () => {
  const r = room();
  r.surplusReview.backlog = 500;
  const review = economicReview(r);
  assert.equal(review.infrastructure, 330);
  assert.equal(review.upgrading, 270);
  r.maintenance.containers.push({ hits:20000,hitsMax:250000,repairTo35:675,atTrigger:true });
  assert.equal(economicReview(r).infrastructure, 600);
  r.maintenance.containers = [];
  r.surplusReview.backlog = 30;
  r.controller.level = 8;
  assert.equal(economicReview(r).held, 570);
});

test('allocation conserves energy at every income, reserve and workload ceiling', () => {
  for (const remaining of [0,1,4,8,20]) for (const stock of [3200,3300,3950,4000]) {
    for (const backlog of [0,30,600,5000]) {
      const r = room();
      r.controllerUpgrade.remaining = remaining;
      r.economyHistory[0].sourceContainerEnergy = stock;
      r.surplusReview.backlog = backlog;
      const before = JSON.stringify(r);
      const p = economicReview(r);
      assert.equal(p.infrastructure + p.upgrading + p.held, p.discretionary);
      assert.ok(p.discretionary <= Math.min(stock-3200, remaining*100, 1000));
      assert.ok(p.infrastructure <= backlog);
      assert.equal(JSON.stringify(r), before);
    }
  }
});

test('a purchase between the economy sample and backup prevents stale surplus proposals', () => {
  const r = room();
  r.spawnRefills = [{ tick:1003, status:'full' }];
  assert.equal(economicReview(r).reason, 'await-post-spawn-sample');
  r.spawnRefills = [{ tick:950, status:'tracking' }];
  assert.equal(economicReview(r).proposal, 'stabilize');
  r.spawnRefills[0].status = 'full';
  assert.equal(economicReview(r).proposal, 'surplus-upgrading');
});
