const test = require('node:test');
const assert = require('node:assert/strict');
const telemetry = require('../scripts/backup-telemetry');

test('dashboard summary exports bounded health, workforce, traffic, decisions and energy history', () => {
  const memory = {
    rooms: {
      W1N1: {
        economy: { samples: [{
          tick: 500, sourceCount: 2, sourceEnergy: 2500,
          sourceContainerEnergy: 900, sourceContainerCapacity: 2000,
          droppedEnergy: 100, spawnEnergyAvailable: 200, spawnEnergyCapacity: 800,
          structureEnergy: { spawn: 100, extension: 50, tower: 0, controllerContainer: 200, storage: 500 },
          creeps: { total: 3, roles: { miner: 2, hauler: 1 }, workParts: 10, carryParts: 8, spawning: 1, nearReplacement: 0 },
          workforceDemand: { miners: { sources: [{ id: 'source-1', requiredWork: 5, activeWork: 5 }] }, haulers: { requiredCarry: 8, activeCarry: 8 } },
          controllerUpgrade: { tick: 499, sourceCount: 2, estimatedIncomePerTick: 20, share: 0.1, budget: 2, spent: 1, remaining: 1 },
          controller: { level: 3, ticksToDowngrade: 20000 },
          performance: { cpuUsed: 4, cpuLimit: 20, cpuBucket: 8000, memoryBytes: 50000 },
        }] },
        traffic: {
          totalMoves: 30, lastDashboardSnapshot: 450,
          tiles: { '10:11': { hits: 20 }, '12:13': { hits: 10 } },
          dashboardCandidates: [{ x: 10, y: 11, hits: 20, share: 0.6, score: 260 }],
          dashboardDecisionTiles: [{ x: 10, y: 11, hits: 20, share: 0.6, score: 260, state: 'candidate', reason: 'Awaiting confidence' }],
        },
        diagnostics: { events: [{ tick: 480, type: 'spawn', summary: 'Spawned hauler' }] },
      },
    },
  };
  const summary = telemetry.buildSummary(memory, '2026-12-17T12:00:00.000Z', Buffer.from('compressed'));
  const room = summary.rooms[0];
  assert.equal(summary.schemaVersion, 2);
  assert.equal(room.health.ticksToDowngrade, 20000);
  assert.equal(room.workforceDemand.haulers.requiredCarry, 8);
  assert.equal(room.controllerUpgrade.budget, 2);
  assert.equal(room.controllerUpgrade.spent, 1);
  assert.equal(room.traffic.totalMoves, 30);
  assert.equal(room.traffic.tiles.length, 2);
  assert.equal(room.traffic.candidates[0].score, 260);
  assert.equal(room.traffic.decisionTiles[0].state, 'candidate');
  assert.equal(room.decisions[0].type, 'spawn');
  assert.equal(room.economyHistory[0].tick, 500);
  assert.equal(JSON.stringify(summary).includes('source-1'), true);
});

test('dashboard client script parses as JavaScript', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'dashboard', 'public', 'index.html'), 'utf8');
  const start = html.indexOf('<script>') + '<script>'.length;
  const end = html.indexOf('</script>', start);
  assert.ok(start >= '<script>'.length && end > start);
  assert.doesNotThrow(() => new Function(html.slice(start, end)));
  const moduleStart = html.indexOf('<script type="module">') + '<script type="module">'.length;
  const moduleEnd = html.indexOf('</script>', moduleStart);
  assert.ok(moduleStart >= '<script type="module">'.length && moduleEnd > moduleStart);
  assert.doesNotThrow(() => new Function(html.slice(moduleStart, moduleEnd)));
});


test('dashboard describes the active adaptive road policy B without stale thresholds', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'dashboard', 'public', 'index.html'), 'utf8');
  assert.match(html, /0\.35%/);
  assert.match(html, /2 qualifying snapshots/);
  assert.match(html, /within 2 tiles/);
  assert.match(html, /score at least 300/);
  assert.match(html, /3 new sites per 500 ticks/);
  assert.match(html, /8 pending globally/);
  assert.doesNotMatch(html, /1% of the room[’']s recorded moves/);
  assert.doesNotMatch(html, /scoring at least 500/);
  assert.doesNotMatch(html, /3 distinct snapshots/);
  assert.doesNotMatch(html, /maximum 2 new sites per 500 ticks/);
});

test('dashboard presents per-tick creep actions and animated energy transfers', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'dashboard', 'public', 'index.html'), 'utf8');
  assert.match(html, /Creep activity timeline/);
  assert.match(html, /sampled every tick/);
  assert.match(html, /up to 301 ticks \/ ~15 minutes/);
  assert.match(html, /decodeCreepFrame/);
  assert.match(html, /makeActionLabel/);
  assert.match(html, /sprite.renderOrder=20/);
  assert.match(html, /depthTest:false,depthWrite:false/);
  assert.match(html, /SphereGeometry\(2\.6,16,12\)/);
  assert.match(html, /transfer.*withdraw.*harvest.*pickup/);
  assert.match(html, /'transfer','withdraw','harvest','pickup','build','upgrade'/);
  assert.match(html, /orbColorFor/);
  assert.doesNotMatch(html, /senderGlow|receiverGlow|glowGeometry|makeGlow/);
  assert.match(html, /orbScaleFor=amount=>Number\.isFinite\(amount\)/);
  assert.match(html, /orbScale:orbScaleFor\(p\.energyAmount\)/);
  assert.match(html, /item\.effect\.orbScale\*\(1\+Math\.sin\(t\*Math\.PI\)\*\.08\)/);
  assert.match(html, /action==='build'.*return 0x55e68a/);
  assert.match(html, /action==='upgrade'.*return 0xb58cff/);
  assert.match(html, /container:0x46d9cf/);
  assert.match(html, /spawn:0xffae55/);
  assert.match(html, /extension:0xf5d66f/);
  assert.match(html, /tower:0xff667a/);
  assert.match(html, /particle.material.color.setHex\(item.effect.color\)/);
  assert.match(html, /particleMaterial.clone\(\)/);
  assert.match(html, /target_to_creep/);
  assert.match(html, /source_to_creep/);
  assert.match(html, /item.effect=\{from:incoming\?targetPos:creepPos,to:incoming\?creepPos:targetPos/);
  assert.doesNotMatch(html, /creep positions sampled every 2 ticks/);
});


test('hauler delivery saturation diagnostic requires explicit cargo and capacity evidence', () => {
  const analytics = require('../dashboard/public/analytics');
  const room = { logistics: { deliveryCapacity: { totalFree: 0 } }, layout: { creepFrames: [
    { tick: 1, creeps: [['h1', 10, 10, 'hauler', 'idle', null, null, null, null, null, null, null, null, 50, 100, true]] },
  ] } };
  const result = analytics.diagnoseRoom(room);
  assert.ok(result.signals.some(signal => signal.title === 'Haulers observed carrying energy with no delivery capacity'));
});

test('dashboard exposes all five read-only operations analyses', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'dashboard', 'public', 'index.html'), 'utf8');
  const analytics = fs.readFileSync(path.join(__dirname, '..', 'dashboard', 'public', 'analytics.js'), 'utf8');
  for (const heading of [
    'Creep efficiency', 'Energy logistics', 'Idle-time watchlist',
    'Road effectiveness', 'Workforce balance',
  ]) assert.ok(html.includes(heading), 'missing operations panel: ' + heading);
  assert.ok(html.includes('<script src="analytics.js"></script>'));
  assert.ok(html.includes('ScreepsAnalytics.analyzeRoom'));
  assert.ok(html.includes('Observed / expected ticks'));
  assert.ok(html.includes('Blocked action results'));
  assert.ok(html.includes('API action returned a non-range error'));
  assert.ok(html.includes('function renderOperations('));
  assert.ok(analytics.includes('travelIntentPercent'));
  assert.ok(analytics.includes('roadRecords'));
  assert.ok(analytics.includes('idleWatchlist'));
  assert.ok(analytics.includes('expectedTickCount'));
  assert.ok(analytics.includes('blockedActions'));
  assert.ok(analytics.includes('estimatedAmount'));
  assert.ok(analytics.includes('amountCoveragePercent'));
  assert.ok(analytics.includes('storeBalance'));
  assert.ok(html.includes('Estimate coverage'));
  assert.ok(html.includes('Gross estimated action volume'));
  assert.ok(html.includes('same energy may be counted more than once'));
  assert.ok(html.includes('Source-container net change'));
  assert.ok(analytics.includes('energyAmountKind'));
  assert.ok(html.includes('does not issue spawn requests or alter role priorities'));
});


test('3D decision overlay is ground-level and depth-occluded like the heatmap', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'dashboard', 'public', 'index.html'), 'utf8');
  const start = html.indexOf('const decisionData=');
  const end = html.indexOf('const animated=[]', start);
  assert.ok(start >= 0 && end > start, 'decision overlay renderer should exist');
  const decisions = html.slice(start, end);
  assert.ok(decisions.includes('new THREE.BoxGeometry(TILE*.96,.045,TILE*.96)'));
  assert.ok(decisions.includes('depthTest:true'));
  assert.ok(decisions.includes('dummy.position.set((p.x-HALF)*TILE,.045,(p.y-HALF)*TILE)'));
  assert.ok(decisions.includes('mesh.renderOrder=3'));
  assert.ok(!decisions.includes('depthTest:false'));
  assert.ok(!decisions.includes('mesh.renderOrder=10'));
  assert.ok(!decisions.includes('TILE*.96,.16'));
});


test('energy logistics analytics sums explicitly estimated energy amounts', () => {
  const analytics = require('../dashboard/public/analytics');
  const result = analytics.analyzeRoom({ layout: { creepFrames: [
    { tick: 1, creeps: [['c1', 10, 10, 'hauler', 'transfer', null, 'target', 11, 10, 'spawn', 'creep_to_target', 40, 'estimated']] },
    { tick: 2, creeps: [['c1', 10, 10, 'hauler', 'withdraw', null, 'box', 9, 10, 'container', 'target_to_creep', 25, 'estimated']] },
  ] } });
  assert.equal(result.energy.estimatedAmount, 65);
  assert.equal(result.energy.amountSamples, 2);
  assert.equal(result.energy.actionSamples, 2);
  assert.equal(result.energy.amountCoveragePercent, 100);
  assert.equal(result.energyRoutes.length, 2);
  assert.equal(result.energyRoutes.find(route => route.action === 'transfer').estimatedAmount, 40);
});


test('energy logistics compares estimates with sampled net store balances in the playback window', () => {
  const analytics = require('../dashboard/public/analytics');
  const result = analytics.analyzeRoom({
    layout: { creepFrames: [{ tick: 100, creeps: [
      ['c1', 10, 10, 'hauler', 'transfer', null, 'spawn', 11, 10, 'spawn', 'creep_to_target', 40, 'estimated'],
    ] }, { tick: 200, creeps: [] }] },
    economyHistory: [
      { tick: 100, sourceContainerEnergy: 500, droppedEnergy: 50, structureEnergy: { spawn: 100, extension: 0, tower: 0, controllerContainer: 0, storage: 0 } },
      { tick: 200, sourceContainerEnergy: 420, droppedEnergy: 20, structureEnergy: { spawn: 130, extension: 10, tower: 0, controllerContainer: 0, storage: 0 } },
      { tick: 300, sourceContainerEnergy: 900, droppedEnergy: 0, structureEnergy: { spawn: 300, extension: 0, tower: 0, controllerContainer: 0, storage: 0 } },
    ],
  });
  assert.equal(result.energy.amountCoveragePercent, 100);
  assert.deepEqual(result.storeBalance, {
    sampleCount: 2, fromTick: 100, toTick: 200,
    sourceContainerDelta: -80, droppedEnergyDelta: -30,
    spawnDelta: 30, extensionDelta: 10, spawnAndExtensionDelta: 40,
    towerDelta: 0, controllerContainerDelta: 0, storageDelta: 0,
  });
});



test('colony diagnostics identify energy, workforce, logistics and infrastructure risks with evidence', () => {
  const analytics = require('../dashboard/public/analytics');
  const result = analytics.diagnoseRoom({
    health: {
      ticksToDowngrade: 1200, spawnEnergyRatio: 0.1,
      sourceContainerEnergy: 950, sourceContainerCapacity: 1000,
      droppedEnergy: 150, economicState: 'emergency recovery',
    },
    workforce: { total: 4, roles: { miner: 1, hauler: 0 }, nearReplacement: 2 },
    workforceDemand: {
      miners: { sources: [{ workGap: 2 }] },
      haulers: { carryGap: 5 },
    },
    traffic: { pendingRoadSites: 8, roadsCompleted: 3, roadOutcomeSamples: 0 },
    performance: { latest: { cpuUsed: 18, cpuLimit: 20, memoryBytes: 1700000 } },
    layout: { creepFrames: [
      { tick: 1, creeps: [['a', 10, 10, 'hauler', 'blocked', 'ERR_FULL']] },
      { tick: 2, creeps: [['a', 10, 10, 'hauler', 'blocked', 'ERR_FULL']] },
    ] },
    economyHistory: [],
  });
  assert.ok(result.counts.critical >= 2);
  assert.ok(result.signals.some(signal => signal.title === 'Estimated miner capacity gap'));
  assert.ok(result.signals.some(signal => signal.title === 'Estimated hauler capacity gap'));
  assert.ok(result.signals.some(signal => signal.title === 'Road construction-site cap reached'));
  assert.ok(result.signals.some(signal => signal.title === 'Serialized Memory is elevated'));
  assert.ok(result.signals.every(signal => signal.evidence && signal.recommendation));
});

test('hauler idle diagnostics distinguish cargo delivery mode from empty collection mode', () => {
  const analytics = require('../dashboard/public/analytics');
  const result = analytics.analyzeRoom({ layout: { creepFrames: [
    { tick: 1, creeps: [['h1', 10, 10, 'hauler', 'idle', null, null, null, null, null, null, null, null, 50, 100, true]] },
    { tick: 2, creeps: [['h1', 10, 10, 'hauler', 'idle', null, null, null, null, null, null, null, null, 0, 100, false]] },
  ] } });
  assert.equal(result.haulerIdle.deliveryMode, 1);
  assert.equal(result.haulerIdle.collectionMode, 1);
});

test('colony diagnostics do not invent warnings when evidence is absent', () => {
  const analytics = require('../dashboard/public/analytics');
  const result = analytics.diagnoseRoom({ layout: { creepFrames: [] }, economyHistory: [] });
  assert.equal(result.signals.length, 0);
  assert.equal(result.coveragePercent, null);
});

test('dashboard navigation is consolidated into three focused destinations including the North Star', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'dashboard', 'public', 'index.html'), 'utf8');
  const tabs = [...html.matchAll(/<button class="tab[^"]*" data-tab="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(tabs, ['overview', 'traffic-workforce', 'north-star']);
  assert.match(html, /id="overview"[^>]*aria-labelledby="overviewTitle"/);
  assert.match(html, /id="traffic-workforce"[^>]*aria-labelledby="trafficWorkforceTitle"/);
  assert.match(html, /id="north-star"[^>]*aria-labelledby="northStarTitle"/);
  assert.match(html, /id="detail-traffic"[^>]* open/);
  assert.match(html, /id="detail-workforce"/);
  assert.match(html, /data-open-detail=/);
  assert.match(html, /id="colonyMaps" class="colony-map-grid"/);
  assert.match(html, /Traffic: On/);
  assert.match(html, /Roads: Off/);
  assert.match(html, /sph=\{radius:window\.matchMedia\('\(max-width:700px\)'\)\.matches\?540:640/);
  assert.match(html, /aria-pressed="false"/);
  assert.match(html, /prefers-reduced-motion:reduce/);
});

test('dashboard exposes bounded telemetry loop errors without treating coverage gaps as errors', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'dashboard', 'public', 'index.html'), 'utf8');
  const backup = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'backup-telemetry.js'), 'utf8');
  assert.match(html, /telemetryIntegrity/);
  assert.match(html, /telemetryErrorTable/);
  assert.match(html, /No game-loop errors recorded in this archived snapshot/);
  assert.match(html, /Missing frames are still tracked separately as coverage gaps/);
  assert.match(backup, /memory\.telemetryErrors\.slice\(-12\)/);
});


test('map controls stay outside the viewport, legend is compact, and chart ignores null points', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'dashboard', 'public', 'index.html'), 'utf8');
  assert.match(html, /points\)\?points:\[\]\)\.filter\(p=>p&&typeof p\.value==='number'/);
  assert.match(html, /\.iso-scene \.world3d-controls\{position:absolute;z-index:6;top:9px;right:18px/);
  assert.match(html, /<details class="map-key" open>/);
  assert.doesNotMatch(html, /<div class="cryptid-legend"/);
  assert.match(html, /Traffic: On/);
  assert.match(html, /Roads: Off/);
  assert.match(html, /@media\(max-width:700px\)\{[\s\S]*?\.command-map-section\{padding:7px\}/);
  assert.match(html, /\.command-map-section\{width:calc\(100% \+ 10px\);margin-left:-5px;margin-right:-5px\}/);
});

test('Overview map key is visible, traffic heatmap redraws on tab activation, and selectors are guarded', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'dashboard', 'public', 'index.html'), 'utf8');
  assert.match(html, /<details class="map-key" open>/);
  assert.doesNotMatch(html, /\.map-key\{display:inline-flex/);
  assert.match(html, /function renderTrafficHeatmap\(roomName\)/);
  assert.match(html, /if\(id==='traffic-workforce'\)requestAnimationFrame/);
  assert.match(html, /id="trafficHeatLegend"/);
  assert.match(html, /function fillSelect\(id,rooms\)\{const el=\$\(id\);if\(!el\)return/);
  assert.match(html, /function selectedRoom\(id\)\{return \$\(id\)\?\.value/);
});

test('traffic tab shows movement and road-building decision heatmaps side by side', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'dashboard', 'public', 'index.html'), 'utf8');
  assert.match(html, /class="heatmap-pair"/);
  assert.match(html, /id="trafficCanvas"/);
  assert.match(html, /id="decisionCanvas"/);
  assert.match(html, /function renderTrafficHeatmap\(roomName\)/);
  assert.match(html, /traffic\.decisionTiles/);
  assert.match(html, /decisionHeatLegend/);
  for (const state of ['approved','pending','built','candidate','emerging','waiting','disconnected','blocked']) assert.ok(html.includes(state));
});

test('energy transfers use named throw and catch poses with a one-second arcing orb', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'dashboard', 'public', 'index.html'), 'utf8');
  assert.match(html, /THROWING ENERGY/);
  assert.match(html, /CATCHING ENERGY/);
  assert.match(html, /duration:1000,arcHeight:34/);
  assert.match(html, /Math\.sin\(Math\.PI\*t\)\*item\.effect\.arcHeight/);
  assert.match(html, /Let an in-flight transfer finish even if playback advances to another tick/);
  assert.match(html, /if\(!item\.effect\|\|!item\.particle\.visible\)/);
  assert.match(html, /item\.model\.arms\[0\]\.rotation\.x/);
  assert.match(html, /item\.effect\.pose==='throw'\?1:-1/);
});
