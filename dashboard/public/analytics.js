(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ScreepsAnalytics = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const WORK_ACTIONS = new Set(['harvest', 'build', 'upgrade', 'repair']);
  const ENERGY_ACTIONS = new Set(['harvest', 'pickup', 'withdraw', 'transfer']);

  function decodeCreep(item) {
    if (!Array.isArray(item)) return item || {};
    return {
      key: item[0], x: item[1], y: item[2], role: item[3], action: item[4],
      detail: item[5], targetId: item[6], targetX: item[7], targetY: item[8],
      targetType: item[9], direction: item[10], energyAmount: item[11], energyAmountKind: item[12],
      cargoEnergy: item[13], cargoCapacity: item[14], working: item[15],
    };
  }

  function analyzeRoom(room) {
    const layout = room && room.layout || {};
    const frames = Array.isArray(layout.creepFrames) ? layout.creepFrames.slice().sort((a, b) => a.tick - b.tick) : [];
    const ticks = frames.map(frame => frame.tick).filter(Number.isFinite);
    const uniqueTicks = Array.from(new Set(ticks));
    const gaps = [];
    for (let i = 1; i < uniqueTicks.length; i++) {
      const gap = uniqueTicks[i] - uniqueTicks[i - 1];
      if (gap > 1) gaps.push({ from: uniqueTicks[i - 1], to: uniqueTicks[i], missing: gap - 1 });
    }

    const creeps = new Map();
    const roleStats = {};
    const energy = { harvest: 0, pickup: 0, withdraw: 0, transfer: 0, incoming: 0, outgoing: 0, estimatedAmount: 0, amountSamples: 0, actionSamples: 0, amountCoveragePercent: null };
    const energyRoutes = new Map();
    const blockedActions = new Map();
    const haulerIdle = { deliveryMode: 0, collectionMode: 0, unknownMode: 0, cargoObserved: 0 };

    frames.forEach(frame => {
      (frame.creeps || []).forEach(raw => {
        const creep = decodeCreep(raw);
        if (!creep.key || !Number.isFinite(creep.x) || !Number.isFinite(creep.y)) return;
        const role = String(creep.role || 'unassigned').toLowerCase();
        const action = String(creep.action || 'idle').toLowerCase();
        let stats = creeps.get(String(creep.key));
        if (!stats) {
          stats = {
            key: String(creep.key), role, observedTicks: 0, idleTicks: 0, travelIntentTicks: 0,
            workTicks: 0, logisticsTicks: 0, blockedTicks: 0, actionCounts: {}, movedTicks: 0,
            movementSteps: 0, consecutiveIntervals: 0, travelNoMoveTicks: 0, last: null,
          };
          creeps.set(String(creep.key), stats);
        }
        stats.observedTicks++;
        stats.actionCounts[action] = (stats.actionCounts[action] || 0) + 1;
        if (action === 'idle') {
          stats.idleTicks++;
          if (role === 'hauler') {
            if (Number.isFinite(creep.cargoEnergy)) {
              haulerIdle.cargoObserved++;
              if (creep.cargoEnergy > 0 && creep.working === true) haulerIdle.deliveryMode++;
              else if (creep.cargoEnergy === 0 && creep.working === false) haulerIdle.collectionMode++;
              else haulerIdle.unknownMode++;
            } else haulerIdle.unknownMode++;
          }
        }
        if (action === 'travel') stats.travelIntentTicks++;
        if (WORK_ACTIONS.has(action)) stats.workTicks++;
        if (['pickup', 'withdraw', 'transfer'].includes(action)) stats.logisticsTicks++;
        if (action === 'blocked') {
          stats.blockedTicks++;
          const reason = String(creep.detail || 'unknown');
          blockedActions.set(reason, (blockedActions.get(reason) || 0) + 1);
        }

        if (stats.last && frame.tick - stats.last.tick === 1) {
          stats.consecutiveIntervals++;
          const moved = creep.x !== stats.last.x || creep.y !== stats.last.y;
          if (moved) {
            stats.movedTicks++;
            stats.movementSteps += Math.max(Math.abs(creep.x - stats.last.x), Math.abs(creep.y - stats.last.y));
          } else if (action === 'travel') {
            stats.travelNoMoveTicks++;
          }
        }
        stats.last = { tick: frame.tick, x: creep.x, y: creep.y };

        if (ENERGY_ACTIONS.has(action)) {
          energy[action]++;
          energy.actionSamples++;
          if (action === 'pickup' || action === 'withdraw') energy.incoming++;
          if (action === 'transfer') energy.outgoing++;
          const x = Number.isInteger(creep.targetX) ? creep.targetX : null;
          const y = Number.isInteger(creep.targetY) ? creep.targetY : null;
          const target = creep.targetType || (action === 'harvest' ? 'source' : 'unknown');
          const direction = creep.direction || (action === 'transfer' ? 'creep_to_target' : 'target_to_creep');
          const key = action + ':' + target + ':' + x + ':' + y;
          const route = energyRoutes.get(key) || { action, targetType: target, x, y, direction, ticks: 0, estimatedAmount: 0, amountSamples: 0 };
          route.ticks++;
          if (Number.isFinite(creep.energyAmount)) {
            route.estimatedAmount += creep.energyAmount;
            route.amountSamples++;
            energy.estimatedAmount += creep.energyAmount;
            energy.amountSamples++;
          }
          energyRoutes.set(key, route);
        }
      });
    });

    const creepList = Array.from(creeps.values()).map(stats => {
      const observed = Math.max(1, stats.observedTicks);
      stats.idlePercent = stats.idleTicks / observed * 100;
      stats.travelIntentPercent = stats.travelIntentTicks / observed * 100;
      stats.movementPercent = stats.movedTicks / Math.max(1, stats.consecutiveIntervals) * 100;
      stats.workPercent = stats.workTicks / observed * 100;
      stats.logisticsPercent = stats.logisticsTicks / observed * 100;
      stats.highIdle = stats.observedTicks >= 30 && stats.idlePercent >= 50 && stats.role !== 'defender';
      return stats;
    });

    creepList.forEach(stats => {
      const role = stats.role;
      const aggregate = roleStats[role] || (roleStats[role] = {
        creeps: 0, observedTicks: 0, idleTicks: 0, travelIntentTicks: 0,
        workTicks: 0, logisticsTicks: 0, blockedTicks: 0, movedTicks: 0,
        movementSteps: 0, consecutiveIntervals: 0,
      });
      aggregate.creeps++;
      ['observedTicks', 'idleTicks', 'travelIntentTicks', 'workTicks', 'logisticsTicks', 'blockedTicks', 'movedTicks', 'movementSteps', 'consecutiveIntervals']
        .forEach(key => aggregate[key] += stats[key]);
    });
    Object.keys(roleStats).forEach(role => {
      const stats = roleStats[role];
      const observed = Math.max(1, stats.observedTicks);
      stats.idlePercent = stats.idleTicks / observed * 100;
      stats.travelIntentPercent = stats.travelIntentTicks / observed * 100;
      stats.workPercent = stats.workTicks / observed * 100;
      stats.logisticsPercent = stats.logisticsTicks / observed * 100;
      stats.blockedPercent = stats.blockedTicks / observed * 100;
      stats.movementPercent = stats.movedTicks / Math.max(1, stats.consecutiveIntervals) * 100;
    });

    energy.amountCoveragePercent = energy.actionSamples
      ? Number((energy.amountSamples / energy.actionSamples * 100).toFixed(1)) : null;

    const economyHistory = Array.isArray(room && room.economyHistory) ? room.economyHistory : [];
    const storeSamples = uniqueTicks.length ? economyHistory.filter(sample =>
      Number.isFinite(sample.tick) && sample.tick >= uniqueTicks[0] &&
      sample.tick <= uniqueTicks[uniqueTicks.length - 1] && sample.structureEnergy) : [];
    let storeBalance = null;
    if (storeSamples.length >= 2) {
      const first = storeSamples[0];
      const last = storeSamples[storeSamples.length - 1];
      const delta = (before, after) => Number.isFinite(before) && Number.isFinite(after) ? after - before : null;
      const structureDelta = key => delta(first.structureEnergy[key], last.structureEnergy[key]);
      const spawnDelta = structureDelta('spawn');
      const extensionDelta = structureDelta('extension');
      storeBalance = {
        sampleCount: storeSamples.length, fromTick: first.tick, toTick: last.tick,
        sourceContainerDelta: delta(first.sourceContainerEnergy, last.sourceContainerEnergy),
        droppedEnergyDelta: delta(first.droppedEnergy, last.droppedEnergy),
        spawnDelta, extensionDelta,
        spawnAndExtensionDelta: spawnDelta === null || extensionDelta === null ? null : spawnDelta + extensionDelta,
        towerDelta: structureDelta('tower'),
        controllerContainerDelta: structureDelta('controllerContainer'),
        storageDelta: structureDelta('storage'),
      };
    }

    const workforce = room && room.workforce || {};
    const demand = room && room.workforceDemand || {};
    const sourceDemand = demand.miners && Array.isArray(demand.miners.sources) ? demand.miners.sources : [];
    const minerDemand = sourceDemand.reduce((sum, source) => {
      sum.required += Number(source.requiredWork) || 0;
      sum.active += Number(source.activeWork) || 0;
      sum.spawning += Number(source.spawningWork) || 0;
      sum.gap += Number(source.workGap) || 0;
      return sum;
    }, { required: 0, active: 0, spawning: 0, gap: 0 });
    const haulers = demand.haulers || {};
    const sites = Array.isArray(layout.sites) ? layout.sites : [];
    const buildSites = sites.filter(site => ['road', 'container', 'extension', 'spawn', 'tower', 'storage', 'link'].includes(site.type));
    const remainingBuildProgress = buildSites.reduce((sum, site) =>
      sum + Math.max(0, (Number(site.progressTotal) || 0) - (Number(site.progress) || 0)), 0);

    const roadRecords = room && room.traffic && Array.isArray(room.traffic.roadRecords)
      ? room.traffic.roadRecords : [];
    const sampledRoads = roadRecords.filter(record => Number(record.sampledAt) > 0);
    const roadResults = sampledRoads.map(record => {
      const before = Number(record.trafficBefore) || 0;
      const after = Number(record.trafficAfter) || 0;
      return {
        x: record.x, y: record.y, createdAt: record.siteCreatedAt,
        completedAt: record.completedAt || null, sampledAt: record.sampledAt,
        before, after, delta: after - before,
        changePercent: before > 0 ? (after - before) / before * 100 : null,
        roadExistsAtSample: record.roadExistsAtSample !== false,
      };
    });

    return {
      frameCount: frames.length,
      firstTick: uniqueTicks.length ? uniqueTicks[0] : null,
      lastTick: uniqueTicks.length ? uniqueTicks[uniqueTicks.length - 1] : null,
      uniqueTickCount: uniqueTicks.length,
      expectedTickCount: uniqueTicks.length ? uniqueTicks[uniqueTicks.length - 1] - uniqueTicks[0] + 1 : 0,
      missingTicks: gaps.reduce((sum, gap) => sum + gap.missing, 0),
      gaps,
      creeps: creepList,
      roleStats,
      blockedActions: Array.from(blockedActions.entries()).map(([detail, ticks]) => ({ detail, ticks })).sort((a, b) => b.ticks - a.ticks),
      energy,
      haulerIdle,
      storeBalance,
      energyRoutes: Array.from(energyRoutes.values()).sort((a, b) => b.ticks - a.ticks),
      idleWatchlist: creepList.filter(stats => stats.highIdle).sort((a, b) => b.idlePercent - a.idlePercent),
      workforce: {
        total: Number(workforce.total) || 0,
        roles: workforce.roles || {},
        workParts: Number(workforce.workParts) || 0,
        carryParts: Number(workforce.carryParts) || 0,
        spawning: Number(workforce.spawning) || 0,
        nearReplacement: Number(workforce.nearReplacement) || 0,
        minerDemand,
        haulerDemand: {
          requiredCarry: Number(haulers.requiredCarry) || 0,
          activeCarry: Number(haulers.activeCarry) || 0,
          spawningCarry: Number(haulers.spawningCarry) || 0,
          gap: Number(haulers.carryGap) || 0,
          unmeasuredSources: Number(haulers.unmeasuredSources) || 0,
        },
        buildSites: buildSites.length,
        remainingBuildProgress,
        controllerUpgrade: room && room.controllerUpgrade || null,
      },
      roads: {
        placed: Number(room && room.traffic && room.traffic.roadSitesRecorded) || 0,
        completed: Number(room && room.traffic && room.traffic.roadsCompleted) || 0,
        pending: Number(room && room.traffic && room.traffic.pendingRoadSites) || 0,
        sampled: sampledRoads.length,
        results: roadResults,
        averageTrafficChangePercent: roadResults.length
          ? roadResults.reduce((sum, result) => sum + (result.changePercent === null ? 0 : result.changePercent), 0) /
            roadResults.filter(result => result.changePercent !== null).length || null
          : null,
      },
    };
  }


  function diagnoseRoom(room) {
    const analysis = analyzeRoom(room);
    const health = room && room.health || {};
    const workforce = room && room.workforce || {};
    const demand = room && room.workforceDemand || {};
    const history = Array.isArray(room && room.economyHistory) ? room.economyHistory : [];
    const signals = [];
    const logistics = room && room.logistics || {};
    const deliveryCapacity = logistics.deliveryCapacity || {};
    const add = (category, severity, title, evidence, recommendation) =>
      signals.push({ category, severity, title, evidence, recommendation });

    const downgrade = Number(health.ticksToDowngrade);
    if (Number.isFinite(downgrade) && downgrade < 4000) {
      add('Energy & survival', downgrade < 1500 ? 'critical' : 'warning',
        'Controller downgrade pressure', 'Controller downgrade in ' + downgrade + ' ticks.',
        'Review upgrade coverage and available energy before changing workforce policy.');
    }
    const spawnRatio = Number(health.spawnEnergyRatio);
    if (Number.isFinite(spawnRatio) && spawnRatio < 0.45) {
      add('Energy availability', spawnRatio < 0.2 ? 'critical' : 'warning',
        'Low spawn energy reserve', Math.round(spawnRatio * 100) + '% of spawn energy capacity is available.',
        'Check source production, hauling coverage and competing energy demand.');
    }
    const containerCapacity = Number(health.sourceContainerCapacity);
    const containerEnergy = Number(health.sourceContainerEnergy);
    const dropped = Number(health.droppedEnergy) || 0;
    const haulerGap = Number(demand.haulers && demand.haulers.carryGap);
    if (containerCapacity > 0 && containerEnergy / containerCapacity >= 0.9 &&
        (dropped >= 50 || haulerGap > 0)) {
      add('Energy logistics', 'warning', 'Energy is accumulating upstream',
        Math.round(containerEnergy / containerCapacity * 100) + '% source-container fill; dropped energy ' +
          dropped + '; estimated hauler CARRY gap ' + (Number.isFinite(haulerGap) ? haulerGap : 'unknown') + '.',
        'Inspect source pickup coverage and hauling routes; these stock levels do not prove delivery throughput.');
    }
    if (analysis.haulerIdle.deliveryMode > 0 || analysis.haulerIdle.collectionMode > 0) {
      const idle = analysis.haulerIdle;
      const free = Number(deliveryCapacity.totalFree);
      if (idle.deliveryMode > 0 && Number.isFinite(free)) {
        add('Energy logistics', free === 0 ? 'warning' : 'info',
          free === 0 ? 'Haulers observed carrying energy with no delivery capacity' : 'Haulers observed idle in delivery mode',
          idle.deliveryMode + ' idle hauler frame(s) had cargo and delivery mode set; latest sampled delivery free capacity is ' + free + ' energy.',
          'Compare the sampled destination capacities with the per-tick cargo and working-state frames. This is a correlation, not proof that a specific creep was blocked.');
      } else if (idle.deliveryMode > 0) {
        add('Energy logistics', 'info', 'Haulers observed idle while carrying energy',
          idle.deliveryMode + ' idle hauler frame(s) had cargo and delivery mode set; delivery-capacity telemetry is unavailable.',
          'Collect a newer logistics sample before concluding that destination saturation caused the idle time.');
      }
      if (idle.collectionMode > 0) {
        add('Energy logistics', 'info', 'Haulers observed idle in collection mode',
          idle.collectionMode + ' idle hauler frame(s) had no cargo and collection mode set.',
          'Inspect the dropped-energy pile list and source-container reserves to see whether pickup opportunities were available. No-target status is not directly recorded.');
      }
    }
    if (dropped >= 100) {
      add('Energy logistics', 'warning', 'Dropped energy is accumulating',
        dropped + ' dropped energy observed in the latest economy sample.',
        'Inspect nearby pickup coverage and whether consumers can accept the energy.');
    }
    if (health.economicState === 'emergency recovery') {
      add('Colony state', 'critical', 'Economic policy reports emergency recovery',
        'Current report-only economic state: emergency recovery.',
        'Review the policy reasons and confirm the room can sustain its spawn before considering changes.');
    }

    const minerSources = demand.miners && Array.isArray(demand.miners.sources) ? demand.miners.sources : [];
    const minerGap = minerSources.reduce((sum, source) => sum + (Number(source.workGap) || 0), 0);
    if (minerGap > 0) {
      add('Workforce', 'warning', 'Estimated miner capacity gap',
        minerGap + ' WORK part(s) below the report-only per-source estimate across ' +
          minerSources.filter(source => Number(source.workGap) > 0).length + ' source(s).',
        'Review source assignments and replacement timing; this estimate does not issue spawn requests.');
    }
    if (Number.isFinite(haulerGap) && haulerGap > 0) {
      add('Workforce', 'warning', 'Estimated hauler capacity gap',
        haulerGap + ' CARRY part(s) below the distance-based estimate.',
        'Review measured source distances and hauling utilization before adjusting the roster.');
    }
    const nearReplacement = Number(workforce.nearReplacement) || 0;
    if (nearReplacement > 0) {
      add('Workforce', 'info', 'Creeps nearing replacement',
        nearReplacement + ' creep(s) are within the sampled replacement window.',
        'Check whether replacement creeps are already spawning and whether critical roles are covered.');
    }
    const buildSites = analysis.workforce.buildSites;
    const builders = Number(workforce.roles && workforce.roles.builder) || 0;
    if (buildSites > 0 && builders === 0) {
      add('Workforce', 'info', 'Construction has no assigned builders',
        buildSites + ' eligible construction site(s) and no builder in the latest roster.',
        'Check whether construction is intentionally deferred during the current room phase.');
    }

    const coverage = analysis.expectedTickCount
      ? analysis.uniqueTickCount / analysis.expectedTickCount : null;
    if (coverage !== null && coverage < 0.8) {
      add('Telemetry & movement', 'info', 'Movement evidence has coverage gaps',
        analysis.uniqueTickCount + ' of ' + analysis.expectedTickCount + ' expected ticks observed (' +
          Math.round(coverage * 100) + '%).',
        'Collect a more complete window before drawing strong conclusions about idle time or movement stalls.');
    }
    const observed = analysis.creeps.reduce((sum, creep) => sum + creep.observedTicks, 0);
    const blocked = analysis.creeps.reduce((sum, creep) => sum + creep.blockedTicks, 0);
    const blockedPercent = observed ? blocked / observed : 0;
    if (blockedPercent >= 0.1) {
      add('Logistics & movement', 'warning', 'Blocked action rate is elevated',
        blocked + ' blocked action frames across ' + observed + ' observed creep frames (' +
          (blockedPercent * 100).toFixed(1) + '%).',
        'Inspect the blocked action result table and affected roles; do not treat travel intent as proof of movement.');
    }
    if (analysis.idleWatchlist.length) {
      add('Workforce utilization', 'info', 'Creeps meet the idle-time review threshold',
        analysis.idleWatchlist.length + ' non-defender creep(s) have at least 30 observed frames and at least 50% idle actions.',
        'Review each creep’s task context; the watchlist is a prompt, not proof of wasted capacity.');
    }

    const traffic = room && room.traffic || {};
    const pendingRoads = Number(traffic.pendingRoadSites) || 0;
    if (pendingRoads >= 8) {
      add('Infrastructure', 'warning', 'Road construction-site cap reached',
        pendingRoads + ' pending road site(s); the global policy cap is 8.',
        'Review pending site progress before expecting additional adaptive road proposals to be placed.');
    }
    const outcomeSamples = Number(traffic.roadOutcomeSamples) || 0;
    const completedRoads = Number(traffic.roadsCompleted) || 0;
    if (completedRoads > 0 && outcomeSamples === 0) {
      add('Infrastructure measurement', 'info', 'Road benefit measurement is pending',
        completedRoads + ' completed road(s), but no post-build outcome samples are available.',
        'Wait for the outcome sampling window; traffic counts alone do not establish travel-time or delivery improvement.');
    }
    const cpu = room && room.performance && room.performance.latest;
    if (cpu && Number.isFinite(cpu.cpuUsed) && Number.isFinite(cpu.cpuLimit) &&
        cpu.cpuLimit > 0 && cpu.cpuUsed / cpu.cpuLimit >= 0.85) {
      add('Runtime budget', 'warning', 'CPU usage is near the limit',
        cpu.cpuUsed.toFixed(2) + ' / ' + cpu.cpuLimit + ' CPU in the latest sample.',
        'Profile before adding more per-tick work; this is a sampled reading.');
    }
    if (cpu && Number.isFinite(cpu.memoryBytes) && cpu.memoryBytes / (2 * 1024 * 1024) >= 0.75) {
      add('Runtime budget', 'warning', 'Serialized Memory is elevated',
        Math.round(cpu.memoryBytes / 1024) + ' KB of 2,048 KB in the latest sample.',
        'Review bounded telemetry retention and Memory growth before expanding stored history.');
    }

    const rank = { critical: 0, warning: 1, info: 2 };
    signals.sort((a, b) => rank[a.severity] - rank[b.severity]);
    return {
      signals,
      counts: {
        critical: signals.filter(signal => signal.severity === 'critical').length,
        warning: signals.filter(signal => signal.severity === 'warning').length,
        info: signals.filter(signal => signal.severity === 'info').length,
      },
      coveragePercent: coverage === null ? null : Number((coverage * 100).toFixed(1)),
      observedFrames: observed,
      blockedFrames: blocked,
    };
  }

  return { analyzeRoom, diagnoseRoom, decodeCreep };
});
