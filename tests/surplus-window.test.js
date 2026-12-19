'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { surplusWindow } = require('../scripts/surplus-window');

function room(tick, capacity = 550) {
  const stocks = { spawnEnergyAvailable: capacity, spawnEnergyCapacity: capacity,
    sourceContainerEnergy: 4000, droppedEnergy: tick, logistics: { deliveryCapacity: { totalFree: 0 } } };
  return { ...stocks, latestSampleTick: tick, sourceContainerCapacity: 4000,
    controller: { level: 2 }, controllerUpgrade: { tick: tick - 1, remaining: 6 },
    surplusReview: { review: 'trial-upgrader-work' }, layout: { tick, sites: [] },
    economyHistory: [100, 200, 300].map(t => ({ ...stocks, tick: t })) };
}

test('a full spawn can still drop below the road reserve after buying one WORK', () => {
  const report = surplusWindow(room(100), room(300));
  assert.deepEqual(report.extraUpgrader, { cost: 200, postSpawnEnergy: 350,
    gapToRoadReserve: 90, review: 'reserve-conflict', idealExtraProgress: 200 });
  assert.equal(surplusWindow(room(100, 1000), room(300, 1000)).extraUpgrader.review, 'review');
});

test('a delivery opening, missing sample, stale budget or repeated endpoint prevents a trial', () => {
  const a = room(100);
  assert.equal(surplusWindow(a, a), null);
  for (const change of [
    b => { b.economyHistory[1].logistics = { deliveryCapacity: { totalFree: 50 } }; },
    b => b.economyHistory.splice(1, 1),
    b => { b.controllerUpgrade.tick--; },
    b => { b.layout.tick--; },
    b => { b.economyHistory[1].tick = 300; }
  ]) {
    const b = room(300);
    change(b);
    assert.equal(surplusWindow(a, b).extraUpgrader.review, 'observe');
  }
});

test('measure progress on comparable sites only and keep outstanding construction visible', () => {
  const a = room(100), b = room(300);
  const site = { type: 'road', x: 4, y: 8, progress: 10, progressTotal: 300 };
  a.layout.sites = [site, { ...site, x: 6 }];
  b.layout.sites = [{ ...site, progress: 110 }, { ...site, x: 7 }];
  const report = surplusWindow(a, b);
  assert.deepEqual(report.construction, { remaining: 480, matchedSites: 1, matchedProgress: 100,
    unmatchedEarlier: 1, unmatchedLater: 1 });
  assert.equal(report.extraUpgrader.review, 'observe');
});

test('a vanished site is not a confirmed completion or a clear window', () => {
  const a = room(100);
  a.layout.sites.push({ type: 'road', x: 4, y: 8, progress: 10, progressTotal: 300 });
  const report = surplusWindow(a, room(300));
  assert.equal(report.construction.matchedProgress, null);
  assert.equal(report.extraUpgrader.idealExtraProgress, null);
});
