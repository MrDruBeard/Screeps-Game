const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const SHARD = process.env.SCREEPS_SHARD || 'shard3';
const API_URL = 'https://screeps.com/api/user/memory?shard=' + SHARD;
const FORMAT_MAGIC = Buffer.from('SCT1');
const IV_BYTES = 12;
const TAG_BYTES = 16;

function describeUnexpectedMemoryResponse(payload) {
  if (payload && typeof payload === 'object' && typeof payload.error === 'string') {
    return 'Screeps API returned an error: ' + payload.error.slice(0, 200);
  }
  if (payload && typeof payload === 'object' && typeof payload.data === 'string') {
    const prefix = payload.data.slice(0, 16).replace(/[\\r\\n\\t]/g, ' ');
    return 'response.data did not start with gz: (value prefix: ' + JSON.stringify(prefix) + ')';
  }
  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    return 'unexpected response object; fields: ' + Object.keys(payload).slice(0, 12).join(', ');
  }
  return 'unexpected response type: ' + (payload === null ? 'null' : Array.isArray(payload) ? 'array' : typeof payload);
}

function decodeMemoryResponse(payload) {
  if (!payload || typeof payload.data !== 'string' || !payload.data.startsWith('gz:')) {
    throw new Error('Screeps Memory response was not in the expected format: ' + describeUnexpectedMemoryResponse(payload));
  }
  const compressed = Buffer.from(payload.data.slice(3), 'base64');
  if (compressed.length === 0) throw new Error('Screeps Memory response was empty');
  const json = zlib.gunzipSync(compressed).toString('utf8');
  return { compressed, memory: JSON.parse(json) };
}

function parseEncryptionKey(value) {
  if (!value) throw new Error('Missing TELEMETRY_ENCRYPTION_KEY secret');
  const key = /^[a-f0-9]{64}$/i.test(value) ? Buffer.from(value, 'hex') : Buffer.from(value, 'base64');
  if (key.length !== 32) {
    throw new Error('TELEMETRY_ENCRYPTION_KEY must be a 32-byte key encoded as 64 hex characters or base64');
  }
  return key;
}

function encryptSnapshot(compressed, key, iv = crypto.randomBytes(IV_BYTES)) {
  if (!Buffer.isBuffer(compressed)) throw new TypeError('Snapshot payload must be a Buffer');
  if (!Buffer.isBuffer(key) || key.length !== 32) throw new Error('AES-256-GCM requires a 32-byte key');
  if (!Buffer.isBuffer(iv) || iv.length !== IV_BYTES) throw new Error('AES-GCM IV must be 12 bytes');
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(compressed), cipher.final()]);
  return Buffer.concat([FORMAT_MAGIC, iv, cipher.getAuthTag(), ciphertext]);
}

function decryptSnapshot(encrypted, key) {
  if (!Buffer.isBuffer(encrypted) || encrypted.length < FORMAT_MAGIC.length + IV_BYTES + TAG_BYTES ||
      !encrypted.subarray(0, FORMAT_MAGIC.length).equals(FORMAT_MAGIC)) {
    throw new Error('Invalid telemetry archive format');
  }
  const ivStart = FORMAT_MAGIC.length;
  const tagStart = ivStart + IV_BYTES;
  const dataStart = tagStart + TAG_BYTES;
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, encrypted.subarray(ivStart, tagStart));
  decipher.setAuthTag(encrypted.subarray(tagStart, dataStart));
  return Buffer.concat([decipher.update(encrypted.subarray(dataStart)), decipher.final()]);
}

function summarizeHeartbeat(value) {
  if (!value || typeof value !== 'object') return null;
  const number = n => Number.isSafeInteger(n) && n >= 0 ? n : null;
  const str = (v, max) => typeof v === 'string' ? v.slice(0, max) : null;
  const failure = value.lastFailure;
  return { tick: number(value.tick), phase: str(value.phase, 120), lastSuccess: number(value.lastSuccess),
    failureCount: number(value.failureCount), consecutiveFailures: number(value.consecutiveFailures),
    lastRecovery: number(value.lastRecovery), lastFailure: failure && typeof failure === 'object' ? {
      tick: number(failure.tick), phase: str(failure.phase, 120), message: str(failure.message, 200) } : null };
}

// Compare pre-intent stocks with actions in [start, end). Never interpolate missing ticks.
function energyFlow(samples, frames) {
  const endpoints = samples.slice(-4);
  const latest = endpoints.at(-1);
  if (!Array.isArray(latest?.sourceStocks)) return null;
  const observed = new Map((frames || []).map(f => [f.tick, f.creeps]));
  const windows = [];
  for (let i = 1; i < endpoints.length; i++) {
    const a = endpoints[i - 1], b = endpoints[i];
    if (b.tick - a.tick !== 100 || !Array.isArray(a.sourceStocks) || !Array.isArray(b.sourceStocks)) continue;
    const actions = [];
    let coverage = 0;
    for (let t = a.tick; t < b.tick; t++) {
      const workers = observed.get(t);
      if (Array.isArray(workers)) { coverage++; actions.push(...workers); }
    }
    const estimate = selected => selected.every(c => c.energyAmountKind === 'estimated' && Number.isFinite(c.energyAmount))
      && coverage === 100 ? selected.reduce((n, c) => n + c.energyAmount, 0) : null;
    const sources = b.sourceStocks.map(end => {
      const start = a.sourceStocks.find(s => s.id === end.id);
      if (!start) return { id: end.id, comparable: false };
      const harvest = actions.filter(c => c.action === 'harvest' && c.targetId === end.id);
      const withdrawals = actions.filter(c => c.action === 'withdraw' &&
        start.containers.some(container => container.id === c.targetId));
      const stockDelta = Number.isFinite(start.energy) && Number.isFinite(end.energy)
        ? end.energy - start.energy : null;
      const harvestEstimate = estimate(harvest);
      const regenerationPossible = stockDelta > 0 ||
        (Number.isFinite(start.regenerationIn) && start.regenerationIn <= 100);
      return { id: end.id, comparable: true, stockDelta, regenerationPossible,
        harvestIntents: harvest.length, harvestEstimate, withdrawalEstimate: estimate(withdrawals),
        unexplainedSourceDelta: stockDelta === null || harvestEstimate === null ? null : stockDelta + harvestEstimate,
        containers: end.containers.map(c => {
          const prior = start.containers.find(p => p.id === c.id);
          return { id: c.id, delta: prior ? c.energy - prior.energy : null };
        }) };
    });
    const transfers = actions.filter(c => c.action === 'transfer');
    const destinations = [...new Set(transfers.map(c => c.targetType || 'unknown'))].map(type => ({
      type, estimated: estimate(transfers.filter(c => (c.targetType || 'unknown') === type)),
    }));
    windows.push({ start: a.tick, end: b.tick, observedTicks: coverage, sources, destinations,
      storageDelta: Number.isFinite(a.structureEnergy?.storage) && Number.isFinite(b.structureEnergy?.storage)
        ? b.structureEnergy.storage - a.structureEnergy.storage : null });
  }
  return { version: 1, tick: latest.tick, stocks: latest.sourceStocks, windows };
}

// Classify observed worker ticks, never fill gaps or infer a collision from a failed move.
function workReport(frames) {
  const timeline = new Map();
  for (const frame of (frames || []).slice(-301)) {
    if (Number.isSafeInteger(frame.tick) && Array.isArray(frame.creeps)) timeline.set(frame.tick, frame.creeps);
  }
  if (!timeline.size) return null;
  const ticks = [...timeline.keys()].sort((a,b) => a-b);
  const roles = new Map();
  for (const tick of ticks) {
    const next = new Map((timeline.get(tick + 1) || []).filter(c => c.key).map(c => [c.key, c]));
    for (const c of timeline.get(tick)) {
      const role = c.role || 'unassigned';
      if (!roles.has(role)) roles.set(role, { role, observations: 0, reasons: {} });
      const row = roles.get(role);
      let reason = 'unknown';
      if (c.spawning) reason = 'spawning';
      else if (c.action === 'travel') {
        const after = next.get(c.key);
        if (c.fatigued) reason = 'fatigue';
        else if (!after || ![c.x,c.y,after.x,after.y].every(Number.isInteger)) reason = 'travelUnknown';
        else reason = c.x === after.x && c.y === after.y ? 'travelStationary' : 'travelMoved';
      } else if (c.action === 'blocked') reason = 'blockedIntent';
      else if (['harvest','withdraw','transfer','pickup','upgrade','build','repair'].includes(c.action)) reason = 'workIntent';
      else if (c.action === 'idle' && (role === 'repairer' || role === 'builder' || role === 'worker')) {
        switch (c.detail) {
          case 'tower-assigned': reason = 'towerAssigned'; break;
          case 'repair-claimed': reason = 'repairClaimed'; break;
          case 'repair-budget': reason = 'repairBudget'; break;
          case 'no-repair': reason = 'noAvailableRepair'; break;
          case 'upgrade-budget': reason = 'upgradeBudget'; break;
        }
        if (reason !== 'unknown' && c.cargoEnergy > 0)
          row.loadedWaits = (row.loadedWaits || 0) + 1;
      } else if (c.action === 'idle' && c.role === 'hauler') {
        if (c.detail === 'no-delivery') reason = 'noDeliveryTarget';
        else if (c.detail === 'no-pickup') reason = 'noPickupTarget';
        else if (c.cargoEnergy > 0) reason = 'loadedIdle';
        else if (c.cargoEnergy === 0) reason = 'emptyIdle';
      }
      row.observations++;
      row.reasons[reason] = (row.reasons[reason] || 0) + 1;
    }
  }
  return { version: 1, start: ticks[0], end: ticks.at(-1), observedTicks: ticks.length,
    missingTicks: ticks.at(-1) - ticks[0] + 1 - ticks.length, roles: [...roles.values()] };
}

// Only export the fixed record fields. Legacy rooms have no observations.
function spawnRefills(rows) {
  if (!Array.isArray(rows)) return null;
  const statuses = ['tracking', 'overlap', 'full', 'gap', 'invalidated', 'timeout'];
  const roles = ['miner', 'hauler', 'upgrader', 'builder', 'worker', 'repairer', 'defender', 'harvester', 'expedition', 'scout'];
  return rows.slice(-12).filter(row => row && statuses.includes(row.status) &&
    [row.tick, row.lastTick, row.cost, row.before, row.capacity].every(Number.isSafeInteger) &&
    row.cost > 0 && row.capacity >= row.before && row.before >= row.cost &&
    row.lastTick >= row.tick && row.lastTick - row.tick <= 500
  ).map(row => {
    const duration = n => Number.isInteger(n) && n > 0 && n <= row.lastTick - row.tick ? n : null;
    return {
      tick: row.tick, lastTick: row.lastTick, status: row.status,
      role: roles.includes(row.role) ? row.role : 'other',
      cost: row.cost, before: row.before, capacity: row.capacity,
      ...(['miner', 'hauler'].includes(row.role) && Number.isInteger(row.activeAfter) &&
        row.activeAfter > 0 && row.activeAfter <= 500 ? { activeAfter: row.activeAfter } : {}),
      reserveTicks: duration(row.reserveTicks),
      fullTicks: row.status === 'full' ? duration(row.fullTicks) : null,
    };
  });
}

// Publish only bounded decision categories and cost, never job targets or plan Memory.
function demandShadow(rows) {
  if (!Array.isArray(rows)) return [];
  const comparisons = ['agree', 'unavailable', 'outside-scope', 'shadow-only', 'legacy-only',
    'different-role', 'different-target'];
  const guards = ['none', 'unknown', 'other-job', 'early-replacement', 'priority', 'unconfirmed', 'legacy'];
  return rows.slice(-12).filter(row => row && Number.isSafeInteger(row.tick) && row.tick >= 0 &&
    comparisons.includes(row.comparison) && guards.includes(row.guard) &&
    [null, 'miner', 'hauler'].includes(row.proposed) && Number.isFinite(row.cpu) && row.cpu >= 0)
    .map(({ tick, comparison, guard, proposed, cpu }) =>
      ({ tick, comparison, guard, proposed, cpu: Number(cpu.toFixed(4)) }));
}

function buildSummary(memory, capturedAt, compressed) {
  const rooms = Object.entries(memory.rooms || {}).filter(([, roomMemory]) => {
    const samples = roomMemory && roomMemory.economy && roomMemory.economy.samples;
    return Array.isArray(samples) && samples.length > 0;
  }).map(([name, roomMemory]) => {
    const budget = roomMemory.defensiveBudget;
    const objective = roomMemory.defensiveObjective;
    const economy = roomMemory && roomMemory.economy || {};
    const samples = Array.isArray(economy.samples) ? economy.samples : [];
    const latest = samples.length ? samples[samples.length - 1] : null;
    const performanceSamples = samples.map(sample => sample.performance)
      .filter(performance => performance && typeof performance.cpuUsed === 'number');
    const averageCpuUsed = performanceSamples.length
      ? Number((performanceSamples.reduce((sum, performance) => sum + performance.cpuUsed, 0) / performanceSamples.length).toFixed(2))
      : null;
    const buckets = performanceSamples.filter(performance => typeof performance.cpuBucket === 'number')
      .map(performance => performance.cpuBucket);
    const memorySizes = performanceSamples.filter(performance => typeof performance.memoryBytes === 'number')
      .map(performance => performance.memoryBytes);
    const policy = roomMemory && roomMemory.economicPolicy || {};
    const trafficMemory = roomMemory && roomMemory.traffic || {};
    const diagnostics = roomMemory && roomMemory.diagnostics || {};
    const trafficDecisionEvents = Array.isArray(trafficMemory.decisionEvents) ? trafficMemory.decisionEvents : [];
    const history = samples.slice(-250).map(sample => ({
      tick: sample.tick,
      sourceEnergy: sample.sourceEnergy,
      sourceContainerEnergy: sample.sourceContainerEnergy,
      droppedEnergy: sample.droppedEnergy,
      spawnEnergyAvailable: sample.spawnEnergyAvailable,
      spawnEnergyCapacity: sample.spawnEnergyCapacity,
      structureEnergy: sample.structureEnergy || null,
      logistics: sample.logistics || null,
    }));
    const tiles = Object.entries(trafficMemory.tiles || {})
      .map(([key, tile]) => {
        const parts = key.split(':').map(Number);
        return { x: parts[0], y: parts[1], hits: Math.round(tile.hits || 0),
          lastSeen: Number(tile.lastSeen) || null,
          ageTicks: latest && Number(tile.lastSeen) ? Math.max(0, latest.tick - tile.lastSeen) : null };
      })
      .sort((a, b) => b.hits - a.hits).slice(0, 100);
    return {
      room: name,
      // CPU covers both renderers across all rooms. Byte count is room-local.
      visualSample: (() => {
        const v=memory.visualPerformance, bytes=v?.roomBytes?.[name];
        if(!Number.isSafeInteger(v?.tick)||!Number.isSafeInteger(bytes)||bytes<0||
          ![v.planCpu,v.objectiveCpu,v.totalCpu].every(n=>Number.isFinite(n)&&n>=0))return null;
        return {tick:v.tick,bytes,planCpu:v.planCpu,objectiveCpu:v.objectiveCpu,totalCpu:v.totalCpu};
      })(),
      infrastructure: name==='W19N23' && roomMemory.planner?.infrastructureTick &&
        Array.isArray(roomMemory.planner.core) ? {
          tick:roomMemory.planner.infrastructureTick,level:roomMemory.planner.rcl,
          footprints:roomMemory.planner.core.slice(0,50).map(({x,y,type,level})=>({x,y,type,level})),
        } : null,
      defense: budget ? {
        tick: budget.tick, enabled: !!budget.enabled, balance: budget.balance,
        tier: objective?.tier || null, goal: objective?.goal ?? null,
        suspended: !!objective?.suspended, spent: budget.spent,
        observedTicks: budget.observedTicks ?? null,
        disabledTicks: budget.disabledTicks ?? null,
        cappedCredit: budget.cappedCredit ?? null,
        clearedCredit: budget.clearedCredit ?? null,
        discretionaryTotal: budget.discretionaryTotal ?? null,
        emergencyTotal: budget.emergencyTotal ?? null,
      } : null,
      // Keep coordinates, identifiers, stockpiles and mission orders private.
      regional: {
        observed: Object.keys(roomMemory.neighbors || {}).length,
        risky: Object.values(roomMemory.neighbors || {}).filter(r => r && r.dangerous).length,
        frontier: Object.values(roomMemory.neighbors || {}).filter(r => r && r.frontier).length,
        energyChange: Number.isFinite(memory.empire?.energy?.change) ? memory.empire.energy.change : null,
      },
      layout: roomMemory.layout && typeof roomMemory.layout === 'object' ? {
        tick: roomMemory.layout.tick || null,
        controller: roomMemory.layout.controller || null,
        structures: Array.isArray(roomMemory.layout.structures) ? roomMemory.layout.structures.slice(0, 500) : [],
        sources: Array.isArray(roomMemory.layout.sources) ? roomMemory.layout.sources.slice(0, 10) : [],
        minerals: Array.isArray(roomMemory.layout.minerals) ? roomMemory.layout.minerals.slice(0, 5) : [],
        sites: Array.isArray(roomMemory.layout.sites) ? roomMemory.layout.sites.slice(0, 100) : [],
        terrainMap: typeof roomMemory.layout.terrainMap === 'string' && roomMemory.layout.terrainMap.length === 2500 ? roomMemory.layout.terrainMap : null,
        creeps: Array.isArray(roomMemory.layout.creeps) ? roomMemory.layout.creeps.slice(0, 100).map(creep => ({
          key: creep.key || null, x: creep.x, y: creep.y, role: creep.role || 'unassigned',
          action: creep.action || 'idle', detail: creep.detail || null,
          targetId: creep.targetId || null, targetX: Number.isInteger(creep.targetX) ? creep.targetX : null,
          targetY: Number.isInteger(creep.targetY) ? creep.targetY : null,
          targetType: creep.targetType || null, direction: creep.direction || null,
          energyAmount: Number.isFinite(creep.energyAmount) ? creep.energyAmount : null,
          energyAmountKind: creep.energyAmountKind || null,
          cargoEnergy: Number.isFinite(creep.cargoEnergy) ? creep.cargoEnergy : null,
          cargoCapacity: Number.isFinite(creep.cargoCapacity) ? creep.cargoCapacity : null,
          working: typeof creep.working === 'boolean' ? creep.working : null,
        })) : [],
        creepFrames: Array.isArray(roomMemory.layout.creepFrames) ? roomMemory.layout.creepFrames.slice(-301).map(frame => ({
          tick: frame.tick,
          creeps: Array.isArray(frame.creeps) ? frame.creeps.slice(0, 100).map(creep => {
            const item = Array.isArray(creep) ? {
              key: creep[0], x: creep[1], y: creep[2], role: creep[3], action: creep[4],
              detail: creep[5], targetId: creep[6], targetX: creep[7], targetY: creep[8],
              targetType: creep[9], direction: creep[10], energyAmount: creep[11], energyAmountKind: creep[12],
              cargoEnergy: creep[13], cargoCapacity: creep[14], working: creep[15], state: creep[16],
            } : creep;
            return {
              key: item.key || null, x: item.x, y: item.y, role: item.role || 'unassigned',
              action: item.action || 'idle', detail: item.detail || null,
              targetId: item.targetId || null, targetX: Number.isInteger(item.targetX) ? item.targetX : null,
              targetY: Number.isInteger(item.targetY) ? item.targetY : null,
              targetType: item.targetType || null, direction: item.direction || null,
              energyAmount: Number.isFinite(item.energyAmount) ? item.energyAmount : null,
              energyAmountKind: item.energyAmountKind || null,
              cargoEnergy: Number.isFinite(item.cargoEnergy) ? item.cargoEnergy : null,
              cargoCapacity: Number.isFinite(item.cargoCapacity) ? item.cargoCapacity : null,
              ...(item.state === 1 ? { spawning: true } : item.state === 2 ? { fatigued: true } : {}),
              working: typeof item.working === 'boolean' ? item.working : null,
            };
          }) : [],
        })) : [],
      } : null,
      economySampleCount: samples.length,
      spawnRefills: spawnRefills(roomMemory.spawnRefills),
      demandShadow: demandShadow(roomMemory.demandShadow),
      firstSampleTick: samples.length ? samples[0].tick : null,
      latestSampleTick: latest ? latest.tick : null,
      sourceEnergy: latest ? latest.sourceEnergy : null,
      sourceContainerEnergy: latest ? latest.sourceContainerEnergy : null,
      sourceContainerCapacity: latest ? latest.sourceContainerCapacity : null,
      droppedEnergy: latest ? latest.droppedEnergy : null,
      logistics: latest ? latest.logistics || null : null,
      spawnEnergyAvailable: latest ? latest.spawnEnergyAvailable : null,
      spawnEnergyCapacity: latest ? latest.spawnEnergyCapacity : null,
      workforce: latest && latest.creeps ? {
        total: latest.creeps.total,
        roles: latest.creeps.roles || {},
        workParts: latest.creeps.workParts,
        carryParts: latest.creeps.carryParts,
        spawning: latest.creeps.spawning,
        nearReplacement: latest.creeps.nearReplacement,
      } : null,
      workforceDemand: latest ? latest.workforceDemand || null : null,
      controllerUpgrade: latest ? latest.controllerUpgrade || null : null,
      controller: latest ? latest.controller || null : null,
      health: latest ? {
        ticksToDowngrade: latest.controller && latest.controller.ticksToDowngrade,
        spawnEnergyRatio: latest.spawnEnergyCapacity
          ? latest.spawnEnergyAvailable / latest.spawnEnergyCapacity : null,
        sourceContainerEnergy: latest.sourceContainerEnergy,
        sourceContainerCapacity: latest.sourceContainerCapacity,
        droppedEnergy: latest.droppedEnergy,
        economicState: policy.state || null,
      } : null,
      traffic: {
        // Only numeric samples leave the private journey ledger.
        journeyComparisons: (Array.isArray(trafficMemory.journeys)?trafficMemory.journeys:[])
          .filter(r=>r?.before && r.count>=3 && r.before.count>=3 && r.roads>r.before.roads &&
            [r.last,r.before.last,r.count,r.before.count,r.ticks,r.before.mean,r.roads,r.before.roads].every(Number.isFinite))
          .slice(-32).map(r=>({last:r.last,beforeLast:r.before.last,addedRoads:r.roads-r.before.roads,
            beforeCount:r.before.count,afterCount:r.count,beforeTicks:r.before.mean,
            afterTicks:r.ticks/r.count,savedTicks:r.before.mean-r.ticks/r.count})),
        totalMoves: Math.round(trafficMemory.totalMoves || 0),
        trackedTiles: Object.keys(trafficMemory.tiles || {}).length,
        tiles,
        candidates: Array.isArray(trafficMemory.dashboardCandidates)
          ? trafficMemory.dashboardCandidates.slice(0, 10) : [],
        decisionTiles: Array.isArray(trafficMemory.dashboardDecisionTiles)
          ? trafficMemory.dashboardDecisionTiles.slice(0, 200) : [],
        decisionEvents: Array.isArray(trafficMemory.decisionEvents)
          ? trafficMemory.decisionEvents.slice(-48).map(event => ({
            tick: Number.isFinite(event.tick) ? event.tick : null,
            type: String(event.type || 'unknown').slice(0, 40),
            status: event.status || null,
            totalMoves: Number.isFinite(event.totalMoves) ? event.totalMoves : null,
            trackedTiles: Number.isFinite(event.trackedTiles) ? event.trackedTiles : null,
            candidateCount: Number.isFinite(event.candidateCount) ? event.candidateCount : null,
            stateCounts: event.stateCounts && typeof event.stateCounts === 'object' ? event.stateCounts : {},
            leadingOptions: Array.isArray(event.leadingOptions) ? event.leadingOptions.slice(0, 5) : [],
            deferredOptions: Array.isArray(event.deferredOptions) ? event.deferredOptions.slice(0, 5) : [],
            candidatesConsidered: Number.isFinite(event.candidatesConsidered) ? event.candidatesConsidered : null,
            created: Array.isArray(event.created) ? event.created.slice(0, 3) : [],
            deferredReason: event.deferredReason || null,
            policy: event.policy || null,
            limits: event.limits || null,
          })) : [],
        decisionEventCount: Array.isArray(trafficMemory.decisionEvents) ? trafficMemory.decisionEvents.length : 0,
        decay: trafficMemory.decayConfig || { interval: 250, aggregateFactor: 0.95, tileFactor: 0.75 },
        candidateSampleTick: trafficMemory.lastDashboardSnapshot || null,
        candidateSampleAge: trafficMemory.lastDashboardSnapshot
          ? Math.max(0, (latest ? latest.tick : 0) - trafficMemory.lastDashboardSnapshot) : null,
        candidateCount: Array.isArray(trafficMemory.dashboardCandidates)
          ? trafficMemory.dashboardCandidates.length : 0,
        candidateTopScore: Array.isArray(trafficMemory.dashboardCandidates) && trafficMemory.dashboardCandidates.length
          ? trafficMemory.dashboardCandidates[0].score : null,
        confidenceTrackedTiles: Object.keys(trafficMemory.candidateHistory || {}).length,
        confidenceRepeatedCandidates: Array.isArray(trafficMemory.dashboardCandidates)
          ? trafficMemory.dashboardCandidates.filter(candidate => candidate.confidenceLabel === 'repeated').length : 0,
        pendingRoadSites: Array.isArray(roomMemory.layout && roomMemory.layout.sites)
          ? roomMemory.layout.sites.filter(site => site.type === 'road').length : 0,
        plannedInfrastructureSites: Array.isArray(roomMemory.layout && roomMemory.layout.sites)
          ? roomMemory.layout.sites.filter(site => ['spawn', 'extension', 'tower', 'storage', 'terminal', 'link', 'container'].includes(site.type))
            .slice(0, 20).map(site => ({ x: site.x, y: site.y, type: site.type })) : [],
        roadSitesRecorded: roomMemory.adaptiveRoads && roomMemory.adaptiveRoads.totalSites || 0,
        roadsCompleted: roomMemory.adaptiveRoads && Array.isArray(roomMemory.adaptiveRoads.built)
          ? roomMemory.adaptiveRoads.built.filter(record => !!record.completedAt).length : 0,
        roadOutcomePending: roomMemory.adaptiveRoads && Array.isArray(roomMemory.adaptiveRoads.built)
          ? roomMemory.adaptiveRoads.built.filter(record => !record.sampledAt).length : 0,
        roadOutcomeSamples: roomMemory.adaptiveRoads && Array.isArray(roomMemory.adaptiveRoads.built)
          ? roomMemory.adaptiveRoads.built.filter(record => !!record.sampledAt).length : 0,
        // Preserve bounded, name-free road records so the dashboard can compare
        // the pre-build traffic proxy with the later sampled tile value.
        roadRecords: roomMemory.adaptiveRoads && Array.isArray(roomMemory.adaptiveRoads.built)
          ? roomMemory.adaptiveRoads.built.slice(-50).map(record => ({
            x: record.x, y: record.y, siteCreatedAt: record.siteCreatedAt || null,
            completedAt: record.completedAt || null, sampledAt: record.sampledAt || 0,
            trafficBefore: Number.isFinite(record.trafficBefore) ? record.trafficBefore : null,
            trafficAfter: Number.isFinite(record.trafficAfter) ? record.trafficAfter : null,
            roadExistsAtSample: typeof record.roadExistsAtSample === 'boolean' ? record.roadExistsAtSample : null,
            roadHits: Number.isFinite(record.roadHits) ? record.roadHits : null,
          })) : [],
      },
      decisions: (Array.isArray(diagnostics.events) ? diagnostics.events.slice(-40) : [])
        .concat(trafficDecisionEvents.map(event => {
          const counts = event.stateCounts || {};
          const top = Array.isArray(event.leadingOptions) ? event.leadingOptions[0] : null;
          const summary = event.type === 'road_construction'
            ? 'Adaptive road construction: ' + (event.status || 'reviewed') + '; ' +
              (Array.isArray(event.created) ? event.created.length : 0) + ' site(s) created from ' +
              (event.candidatesConsidered || 0) + ' approved candidate(s).' +
              (event.deferredReason ? ' Deferred: ' + event.deferredReason : '')
            : 'Road review: ' + (event.candidateCount || 0) + ' candidate(s); ' +
              (counts.approved || 0) + ' approved; ' + (counts.emerging || 0) + ' emerging; ' +
              (counts.disconnected || 0) + ' disconnected; ' + (counts.blocked || 0) + ' blocked.' +
              (top ? ' Leading option ' + top.x + ',' + top.y + ' (' + top.state + '): ' + top.reason : '');
          return { tick: Number.isFinite(event.tick) ? event.tick : null, type: 'traffic', summary: summary.slice(0, 180) };
        }))
        .sort((a, b) => (a.tick || 0) - (b.tick || 0)).slice(-40),
      economyHistory: history,
      performance: latest && latest.performance ? {
        latest: latest.performance,
        averageCpuUsed,
        minimumCpuBucket: buckets.length ? Math.min.apply(null, buckets) : null,
        maximumMemoryBytes: memorySizes.length ? Math.max.apply(null, memorySizes) : null,
        samples: performanceSamples.length,
      } : null,
      economicState: policy.state || null,
      economicReasons: policy.reasons || [],
      replacementForecast: (() => {
        const f=policy.forecast, s=f?.replacementShadow;
        if(!s||!Number.isSafeInteger(policy.lastEvaluationTick))return null;
        const number=n=>Number.isSafeInteger(n)&&n>=0?n:null;
        const body=b=>({cost:number(b?.cost),spawnTicks:number(b?.spawnTicks)});
        return {tick:policy.lastEvaluationTick,activeReserve:number(f.reserve),
          candidateReserve:number(s.reserve),miner:body(s.miner),hauler:body(s.hauler),
          minerLead:number(s.minerLead),deliveryLead:number(s.deliveryLead),
          miningRisk:s.miningRisk===true,deliveryRisk:s.deliveryRisk===true};
      })(),
      lastPolicyChangeTick: policy.lastChangedTick || null,
    };
  }).sort((a, b) => a.room.localeCompare(b.room));

  for (const room of rooms) {
    if (room.room === 'W19N23' && room.layout) {
      try { room.fortification = require('./fortification-report').report(room.layout).progress; }
      catch (_) { room.fortification = null; }
    }
    try { room.workReport = workReport(room.layout?.creepFrames); }
    catch (_) { room.workReport = null; }
    try {
      room.energyFlow = energyFlow(memory.rooms[room.room].economy.samples, room.layout?.creepFrames);
    } catch (_) {
      room.energyFlow = null; // Malformed optional observations must never stop a backup.
    }
    try {
      const samples = memory.rooms[room.room].economy.samples;
      room.minerForecast = require('./miner-forecast').forecastMiners(room, samples.at(-1)?.minerTiming);
    } catch (_) { room.minerForecast = null; }
    try { room.minerArrivals = require('./miner-arrivals').minerArrivals(room); }
    catch (_) { room.minerArrivals = null; }
    try { room.maintenance = require('./infrastructure-review').maintenanceStatus(room); }
    catch (_) { room.maintenance = null; }
    try { room.haulReservations = require('./haul-reservations').reservationReview(room); }
    catch (_) { room.haulReservations = null; }
    try { room.workforceForecast = require('./workforce-forecast').forecast(room); }
    catch (_) { room.workforceForecast = null; }
    try {
      const { journeys, surplus } = require('./route-review');
      room.haulJourneys = journeys(room.layout?.creepFrames);
      room.surplusReview = Array.isArray(memory.rooms[room.room].layout?.sites) ? surplus(room) : null;
    } catch (_) {
      room.haulJourneys = room.surplusReview = null;
    }
    try { room.economicReview = require('./economic-review').economicReview(room); }
    catch (_) { room.economicReview = null; }
    try { room.investmentShadow = require('./investment-shadow').review(room); }
    catch (_) { room.investmentShadow = null; }
  }
  return {
    schemaVersion: 2,
    runtimeHeartbeat: summarizeHeartbeat(memory.runtimeHeartbeat),
    shard: SHARD,
    capturedAt,
    archiveFormat: 'SCT1 (AES-256-GCM encrypted Screeps gzip Memory payload)',
    compressedMemoryBytes: compressed.length,
    compressedMemorySha256: crypto.createHash('sha256').update(compressed).digest('hex'),
    roomCount: rooms.length,
    telemetryErrors: Array.isArray(memory.telemetryErrors)
      ? memory.telemetryErrors.slice(-12).map(event => ({
        tick: Number.isFinite(event.tick) ? event.tick : null,
        phase: String(event.phase || 'unknown').slice(0, 80),
        name: String(event.name || 'Error').slice(0, 80),
        message: String(event.message || '').slice(0, 240),
      })) : [],
    creepMemoryCount: Object.keys(memory.creeps || {}).length,
    flagCount: Object.keys(memory.flags || {}).length,
    rooms,
  };
}
async function fetchMemory(token, fetchImpl = fetch) {
  const response = await fetchImpl(API_URL, {
    method: 'GET',
    headers: { 'X-Token': token, Accept: 'application/json' },
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) {
    const retry = response.headers && response.headers.get('retry-after');
    throw new Error('Screeps Memory request failed with HTTP ' + response.status +
      (retry ? ' (Retry-After: ' + retry + ')' : ''));
  }
  return response.json();
}

// Compare recorded ticks with an independent shard clock. Lag is evidence, not a root-cause diagnosis.
function assessFreshness(summary, worldTick) {
  const valid = tick => Number.isSafeInteger(tick) && tick >= 0;
  const rooms = summary.rooms.map(room => {
    const ticks = (room.layout?.creepFrames || []).map(frame => frame.tick).filter(valid);
    const frameTick = ticks.length ? Math.max(...ticks) : null;
    return { room: room.room, frameTick,
      economyTick: valid(room.latestSampleTick) ? room.latestSampleTick : null,
      frameLagTicks: valid(worldTick) && frameTick !== null ? worldTick - frameTick : null };
  });
  return { worldTick: valid(worldTick) ? worldTick : null, rooms };
}

async function fetchWorldTick(fetchImpl = fetch) {
  const response = await fetchImpl('https://screeps.com/api/game/time?shard=' + encodeURIComponent(SHARD), {
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('Game clock HTTP ' + response.status);
  const result = await response.json();
  if (!Number.isSafeInteger(result.time) || result.time < 0) throw new Error('Invalid game clock');
  return result.time;
}

function compareModules(modules, sourceDir = path.join(__dirname, '..', 'src')) {
  if (!modules || typeof modules !== 'object' || Array.isArray(modules)) return 'unknown';
  try {
    const files = fs.readdirSync(sourceDir).filter(file => file.endsWith('.js'));
    if (!files.includes('main.js')) return 'unknown';
    if (Object.keys(modules).length !== files.length) return 'mismatch';
    return files.every(file => modules[path.basename(file, '.js')] ===
      fs.readFileSync(path.join(sourceDir, file), 'utf8')) ? 'match' : 'mismatch';
  } catch (_) {
    return 'unknown';
  }
}

// Only retain the comparison. Never log branch names, modules, credentials or error bodies.
async function checkActiveBranch(token, target, fetchImpl = fetch, checks = {}) {
  try {
    const response = await fetchImpl('https://screeps.com/api/user/code?branch=%24activeWorld', {
      method: 'GET', redirect: 'error', headers: { 'X-Token': token, Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return 'unknown';
    const data = await response.json();
    if (data?.ok !== 1 || typeof data.branch !== 'string' || !data.branch.trim() ||
        data.branch.startsWith('$')) return 'unknown';
    checks.moduleCheck = compareModules(data.modules);
    return data.branch === target ? 'match' : 'mismatch';
  } catch (_) {
    return 'unknown';
  }
}

// The Memory and clock reads are sequential. Small offsets alone cannot diagnose a stall.
function runtimeWarnings(summary) {
  const warnings = [];
  if (summary.moduleCheck === 'mismatch') warnings.push('runtime-code-mismatch');
  if (summary.activeBranchCheck === 'mismatch') warnings.push('active-branch-mismatch');
  if (summary.runtimeHeartbeat?.consecutiveFailures > 0) warnings.push('loop-failures');
  if (summary.freshness.rooms.some(room => room.frameLagTicks > 10)) warnings.push('frame-lag');
  if (!summary.freshness.rooms.length || summary.freshness.rooms.some(room => room.frameLagTicks === null))
    warnings.push('freshness-unknown');
  return warnings;
}

// A successful deployment trigger is asynchronous. Require a completed heartbeat
// strictly beyond the shard clock observed after that trigger, not just a newer archive.
async function waitForPostDeployHeartbeat({ readClock, readPayload, sleep = ms => new Promise(resolve => setTimeout(resolve, ms)), attempts = 4 }) {
  let baseline;
  try { baseline = await readClock(); } catch (_) { return { status: 'clock-unavailable' }; }
  if (!Number.isSafeInteger(baseline) || baseline < 0) return { status: 'clock-unavailable' };
  for (let i = 0; i < attempts; i++) {
    await sleep(15000);
    try {
      const payload = await readPayload();
      const heartbeat = summarizeHeartbeat(decodeMemoryResponse(payload).memory.runtimeHeartbeat);
      if (heartbeat?.phase === 'complete' && heartbeat.lastSuccess > baseline && heartbeat.consecutiveFailures === 0)
        return { status: 'fresh-heartbeat', baseline, payload };
    } catch (_) { return { status: 'read-unavailable', baseline }; }
  }
  return { status: 'heartbeat-unconfirmed', baseline };
}

async function runBackup(options = {}) {
  const token = options.token || process.env.SCREEPS_TOKEN;
  if (!token) throw new Error('Missing SCREEPS_TOKEN secret');
  const key = options.key || parseEncryptionKey(process.env.TELEMETRY_ENCRYPTION_KEY);
  const postDeploy = !options.payload && process.env.SCREEPS_POST_DEPLOY === 'true' ? await waitForPostDeployHeartbeat({ readClock: () => fetchWorldTick(options.fetchImpl), readPayload: () => fetchMemory(token, options.fetchImpl) }) : null;
  const payload = options.payload || postDeploy?.payload || await fetchMemory(token, options.fetchImpl);
  const decoded = decodeMemoryResponse(payload);
  const capturedAt = options.capturedAt || new Date().toISOString();
  const summary = buildSummary(decoded.memory, capturedAt, decoded.compressed);
  let worldTick = options.worldTick ?? null;
  if (!options.payload && worldTick === null) {
    try { worldTick = await fetchWorldTick(options.fetchImpl); }
    catch (_) { console.warn('Telemetry freshness: independent game clock unavailable'); }
  }
  summary.freshness = assessFreshness(summary, worldTick);
  summary.moduleCheck = 'unknown';
  summary.activeBranchCheck = options.payload ? 'unknown' :
    await checkActiveBranch(token, process.env.SCREEPS_BRANCH || 'default', options.fetchImpl, summary);
  summary.runtimeWarnings = runtimeWarnings(summary);
  if (postDeploy) {
    summary.postDeploy = { status: postDeploy.status, baseline: postDeploy.baseline ?? null, deploymentSha: process.env.SCREEPS_DEPLOYMENT_SHA || null };
    if (postDeploy.status !== 'fresh-heartbeat') summary.runtimeWarnings.push('post-deploy-heartbeat-unconfirmed');
  }
  const encrypted = encryptSnapshot(decoded.compressed, key);
  const outputDir = options.outputDir || process.env.TELEMETRY_OUTPUT_DIR || path.join(process.cwd(), 'telemetry-export');
  const stamp = capturedAt.replace(/[:.]/g, '-');
  const runId = process.env.GITHUB_RUN_ID || 'manual';
  fs.mkdirSync(outputDir, { recursive: true });
  const archiveName = stamp + '-' + runId + '.json.gz.enc';
  const summaryName = stamp + '-' + runId + '.summary.json';
  fs.writeFileSync(path.join(outputDir, archiveName), encrypted);
  fs.writeFileSync(path.join(outputDir, summaryName), JSON.stringify(summary, null, 2) + '\n');
  return { archiveName, summaryName, summary };
}

async function runDecrypt(inputPath, outputPath) {
  const key = parseEncryptionKey(process.env.TELEMETRY_ENCRYPTION_KEY);
  const compressed = decryptSnapshot(fs.readFileSync(inputPath), key);
  const json = zlib.gunzipSync(compressed);
  JSON.parse(json.toString('utf8'));
  fs.writeFileSync(outputPath, json);
}

async function main(argv) {
  if (argv[0] === '--decrypt') {
    if (!argv[1] || !argv[2]) throw new Error('Usage: node scripts/backup-telemetry.js --decrypt <archive> <output.json>');
    await runDecrypt(argv[1], argv[2]);
    console.log('Decrypted Memory snapshot to', argv[2]);
    return;
  }
  const result = await runBackup();
  console.log('Backed up Screeps Memory:', result.archiveName);
  console.log('Wrote summary:', result.summaryName);
  console.log('Telemetry freshness:', JSON.stringify(result.summary.freshness));
  console.log('Active world branch vs upload target:', result.summary.activeBranchCheck);
  if (result.summary.activeBranchCheck === 'unknown') console.warn('::warning::Active branch unavailable');
  for (const warning of result.summary.runtimeWarnings) console.warn('::warning::Screeps telemetry ' + warning);
  console.log('Rooms:', result.summary.roomCount, '| creep memory entries:', result.summary.creepMemoryCount);
}

if (require.main === module) {
  main(process.argv.slice(2)).catch(error => {
    console.error('Telemetry backup failed:', error.message || error);
    process.exitCode = 1;
  });
}

module.exports = {
  decodeMemoryResponse, parseEncryptionKey, encryptSnapshot, decryptSnapshot,
  waitForPostDeployHeartbeat, compareModules, checkActiveBranch, runtimeWarnings, workReport, energyFlow, demandShadow, buildSummary, fetchMemory, runBackup, runDecrypt, assessFreshness, fetchWorldTick,
};
