// Records actual creep movement (not stationary occupancy) to build a room traffic heatmap.
const DECAY_INTERVAL = 250;
const DECAY_FACTOR = 0.95;
const TILE_DECAY_FACTOR = 0.75;
const MAX_DECISION_EVENTS = 48;
const MAX_TILES = 200;
const MIN_TILE_HITS = 8;
const MIN_TRAFFIC_SHARE = 0.0035;
const REPORT_INTERVAL = 500;
const CONFIDENCE_SAMPLE_INTERVAL = 500;
const CONFIDENCE_MAX_SAMPLE_GAP = 750;
const CONFIDENCE_STALE_TICKS = 1500;
const MAX_CONFIDENCE_RECORDS = 200;

const ROAD_PLAN_INTERVAL = 500;
const MAX_ROADS_PER_INTERVAL = 3;
const MAX_PENDING_ROAD_SITES = 8;
const MIN_AUTO_ROAD_SCORE = 300;
const SURPLUS_SHARE = 0.0015;
const SURPLUS_SCORE = 220;
const MIN_AUTO_ROAD_CONFIDENCE = 2;
const GLOBAL_SITE_LIMIT = 100;
const ROOM_SITE_LIMIT = 10;
const GLOBAL_SITE_RESERVE = 5;
const ROOM_SITE_RESERVE = 2;
const ROAD_OUTCOME_SAMPLE_AGE = 5000;
const MAX_ROAD_RECORDS = 50;

function ownedRoom(room) {
  return room && room.controller && room.controller.my;
}

function getMemory(room) {
  room.memory.traffic = room.memory.traffic || {
    tiles: {},
    totalMoves: 0,
    lastDecay: Game.time,
    lastCandidateReport: 0,
    candidateHistory: {},
  };
  const mem = room.memory.traffic;
  mem.tiles = mem.tiles || {};
  mem.totalMoves = Number(mem.totalMoves) || 0;
  mem.lastDecay = Number(mem.lastDecay) || Game.time;
  mem.candidateHistory = mem.candidateHistory && typeof mem.candidateHistory === 'object'
    ? mem.candidateHistory : {};
  mem.decisionEvents = Array.isArray(mem.decisionEvents) ? mem.decisionEvents : [];
  if (!mem.decayConfig || mem.decayConfig.interval !== DECAY_INTERVAL ||
      mem.decayConfig.aggregateFactor !== DECAY_FACTOR || mem.decayConfig.tileFactor !== TILE_DECAY_FACTOR) {
    mem.decayConfig = { interval: DECAY_INTERVAL, aggregateFactor: DECAY_FACTOR, tileFactor: TILE_DECAY_FACTOR };
  }
  return mem;
}

function getRoadMemory(room) {
  room.memory.adaptiveRoads = room.memory.adaptiveRoads || {
    lastRun: 0,
    built: [],
    totalSites: 0,
    lastReport: 0,
    lastOutcomeSample: 0,
  };
  const mem = room.memory.adaptiveRoads;
  mem.built = Array.isArray(mem.built) ? mem.built : [];
  mem.totalSites = Number(mem.totalSites) || 0;
  mem.lastRun = Number(mem.lastRun) || 0;
  mem.lastOutcomeSample = Number(mem.lastOutcomeSample) || 0;
  return mem;
}

function decay(mem) {
  const periods = Math.floor((Game.time - mem.lastDecay) / DECAY_INTERVAL);
  if (periods <= 0) return;
  const factor = Math.pow(DECAY_FACTOR, periods);
  const tileFactor = Math.pow(TILE_DECAY_FACTOR, periods);
  mem.totalMoves *= factor;
  for (const key in mem.tiles) {
    // Tile evidence fades faster than the room-wide activity baseline. A route
    // that stops being used therefore loses relative priority to newly active routes.
    mem.tiles[key].hits *= tileFactor;
    for(const field of ['bodyCrossings','loadedCrossings','weightedCrossings','fatigueTicks','stationaryTicks','travelDelayTicks','unfatiguedTravelDelayTicks'])if(Number.isFinite(mem.tiles[key][field]))mem.tiles[key][field]*=tileFactor;
    for (const role in mem.tiles[key].roles || {}) mem.tiles[key].roles[role] *= tileFactor;
    if (mem.tiles[key].hits < 1) delete mem.tiles[key];
  }
  for(const k in mem.destinations||{}){
    const d=mem.destinations[k];d.arrivals*=tileFactor;
    if(d.arrivals<0.25)delete mem.destinations[k];
  }
  mem.lastDecay += periods * DECAY_INTERVAL;
}

function trim(mem) {
  const keys = Object.keys(mem.tiles);
  if (keys.length <= MAX_TILES) return;
  keys.sort((a, b) => mem.tiles[a].hits - mem.tiles[b].hits);
  for (let i = 0; i < keys.length - MAX_TILES; i++) delete mem.tiles[keys[i]];
}

function recordMove(room, x, y, role, movement) {
  if (!ownedRoom(room)) return;
  const mem = getMemory(room);
  const key = x + ':' + y;
  if (!mem.tiles[key]) mem.tiles[key] = { hits: 0, lastSeen: Game.time };
  mem.tiles[key].hits += 1;
  const tile = mem.tiles[key];
  const category = ['miner','hauler','worker','builder','upgrader','repairer','defender','scout'].includes(role) ? role : 'other';
  tile.roles = tile.roles || {};
  tile.roles[category] = (tile.roles[category] || 0) + 1;
  if(movement){
    tile.bodyCrossings=(tile.bodyCrossings||0)+movement.parts;
    tile.loadedCrossings=(tile.loadedCrossings||0)+(movement.loaded?1:0);
    tile.weightedCrossings=(tile.weightedCrossings||0)+movement.weight;
  }
  mem.tiles[key].lastSeen = Game.time;
  mem.totalMoves += 1;
  trim(mem);
}

// Compare consecutive local travel intents with matching start, destination,
// body, load and path. A stall adds elapsed time without adding a crossing.
function observeJourney(room,creep,previous,intent,arrived) {
  const pos=creep.pos, mem=creep.memory;
  const dx=pos.x-previous.x,dy=pos.y-previous.y;
  if(Math.abs(dx)>1||Math.abs(dy)>1||!Array.isArray(creep.body)||!creep.body.length){
    delete mem.roadLeg;
    return;
  }
  const target=intent.targetX+':'+intent.targetY;
  const body=creep.body.map(p=>p.type+(p.hits===0?'-':'')+(p.boost||'')).join('.');
  const profile=[target,intent.detail,body,Math.ceil((creep.store?.getUsedCapacity?.()||0)/50)].join('/');
  let leg=mem.roadLeg;
  if(!leg||leg.tick!==Game.time-1||leg.profile!==profile){
    leg=mem.roadLeg={start:Game.time-1,origin:previous.y*50+previous.x,profile,path:'',roads:0,fatigue:0};
  }
  leg.tick=Game.time;
  if(previous.fatigue>0)leg.fatigue++;
  if(dx||dy){
    leg.path+=String(4+3*dy+dx);
    if(room.lookForAt(LOOK_STRUCTURES,pos.x,pos.y).some(s=>s.structureType==='road'))leg.roads++;
  }
  if(Game.time-leg.start>150){delete mem.roadLeg;return;}
  if(!arrived)return;
  delete mem.roadLeg;
  if(leg.path.length<2)return;
  const traffic=getMemory(room);
  const rows=traffic.journeys||(traffic.journeys=[]);
  const key=leg.origin+'/'+profile+'/'+leg.path;
  let row=rows.find(r=>r.key===key);
  if(!row){
    if(rows.length>=32)rows.sort((a,b)=>a.last-b.last).shift();
    row={key,target,roads:leg.roads,count:0,ticks:0,fatigue:0};
    rows.push(row);
  }
  if(row.roads!==leg.roads){
    if(leg.roads>row.roads && row.count>=3){
      row.before={roads:row.roads,count:row.count,mean:row.ticks/row.count,last:row.last};
    }else delete row.before;
    row.roads=leg.roads;
    row.count=row.ticks=row.fatigue=0;
  }
  row.count++;
  row.ticks+=Game.time-leg.start;
  row.fatigue+=leg.fatigue;
  row.last=Game.time;
}

function run() {
  for (const roomName in Game.rooms) {
    const room = Game.rooms[roomName];
    if (ownedRoom(room)) decay(getMemory(room));
  }

  for (const name in Game.creeps) {
    const creep = Game.creeps[name];
    const pos = creep.pos;
    const previous = creep.memory.__trafficLastPos;
    if (previous && (previous.tick == null || previous.tick === Game.time - 1) && (previous.roomName !== pos.roomName || previous.x !== pos.x || previous.y !== pos.y)) {
      const destinationRoom = Game.rooms[pos.roomName];
      const body=Array.isArray(creep.body)?creep.body:[];
      const loaded=creep.store?.getUsedCapacity?.()||0;
      const weight=body.filter(p=>p.type!=='move'&&p.type!=='carry').length+Math.min(body.filter(p=>p.type==='carry').length,Math.ceil(loaded/50));
      recordMove(destinationRoom, pos.x, pos.y, creep.memory.role,{parts:body.length,loaded:loaded>0,weight});
    }
    if(previous?.tick===Game.time-1&&previous.roomName===pos.roomName&&previous.x===pos.x&&previous.y===pos.y){
      const room=Game.rooms[pos.roomName];
      if(room&&ownedRoom(room)){
        const tile=getMemory(room).tiles[pos.x+':'+pos.y];
        if(tile){
          tile.stationaryTicks=(tile.stationaryTicks||0)+1;
          if(previous.fatigue>0)tile.fatigueTicks=(tile.fatigueTicks||0)+1;
          const intent=creep.memory.__dashboardAction;
          if(intent?.tick===Game.time-1&&intent.action==='travel'){
            tile.travelDelayTicks=(tile.travelDelayTicks||0)+1;
            if(previous.fatigue===0)tile.unfatiguedTravelDelayTicks=(tile.unfatiguedTravelDelayTicks||0)+1;
          }
        }
      }
    }
    const intent=creep.memory.__dashboardAction;
    if(previous?.tick===Game.time-1&&previous.roomName===pos.roomName&&intent?.tick===Game.time-1&&intent.action==='travel'&&Number.isInteger(intent.targetX)&&Number.isInteger(intent.targetY)){
      const range=p=>Math.max(Math.abs(p.x-intent.targetX),Math.abs(p.y-intent.targetY));
      const goal=intent.targetType==='controller'||['build','repair','upgrade'].includes(intent.detail)?3:1;
      const room=Game.rooms[pos.roomName];
      if(ownedRoom(room)&&room.name==='W19N23'&&Game.shard?.name==='shard3'&&range(previous)>goal &&
         (!Game.cpu||Game.cpu.bucket>=5000&&Game.cpu.getUsed()<Game.cpu.limit*.5)){
        observeJourney(room,creep,previous,intent,range(pos)<=goal);
      }
      if(room&&ownedRoom(room)&&range(previous)>goal&&range(pos)<=goal){
        const mem=getMemory(room);const destinations=mem.destinations||(mem.destinations={});
        const k=intent.targetX+':'+intent.targetY;
        const d=destinations[k]||(destinations[k]={arrivals:0,lastSeen:Game.time});
        d.arrivals++;d.lastSeen=Game.time;
        const keys=Object.keys(destinations);
        if(keys.length>50){keys.sort((a,b)=>destinations[a].lastSeen-destinations[b].lastSeen);delete destinations[keys[0]];}
      }
    }
    creep.memory.__trafficLastPos = { roomName: pos.roomName, x: pos.x, y: pos.y, tick: Game.time, fatigue:creep.fatigue||0 };
  }
}

function isRoadEligible(room, x, y, workTiles, terrain) {
  if (x <= 0 || x >= 49 || y <= 0 || y >= 49) return false;
  if (terrain.get(x, y) === TERRAIN_MASK_WALL) return false;
  if (workTiles[x + ':' + y]) return false;

  const structures = room.lookForAt(LOOK_STRUCTURES, x, y);
  if (structures.some(s =>
    s.structureType !== STRUCTURE_ROAD &&
    s.structureType !== STRUCTURE_CONTAINER &&
    s.structureType !== STRUCTURE_RAMPART
  )) return false;
  if (structures.some(s => s.structureType === STRUCTURE_ROAD)) return false;

  const sites = room.lookForAt(LOOK_CONSTRUCTION_SITES, x, y);
  if (sites.length > 0) return false;
  return true;
}

function drawHeatmap(room) {
  if (!ownedRoom(room) || typeof RoomVisual === 'undefined') return;
  const mem = getMemory(room);
  const keys = Object.keys(mem.tiles);
  if (keys.length === 0) {
    // Keep a visible diagnostic so an empty data set is distinguishable from a missing visual.
    const visual = new RoomVisual(room.name);
    visual.text('Traffic: collecting movement data', 1, 1, {
      color: '#ffffff',
      font: 0.7,
      align: 'left',
      opacity: 0.9,
    });
    return;
  }

  let maxHits = 0;
  for (const key of keys) maxHits = Math.max(maxHits, mem.tiles[key].hits);
  if (maxHits <= 0) return;

  const visual = new RoomVisual(room.name);
  for (const key of keys) {
    const parts = key.split(':');
    const x = Number(parts[0]);
    const y = Number(parts[1]);
    const hits = mem.tiles[key].hits;
    const intensity = Math.min(1, hits / maxHits);
    const color = intensity >= 0.66 ? '#ff453a' : intensity >= 0.33 ? '#ffd60a' : '#30d158';
    visual.circle(x, y, {
      radius: 0.28 + intensity * 0.22,
      fill: color,
      opacity: 0.18 + intensity * 0.52,
      stroke: color,
      strokeWidth: 0.05,
    });
    if (hits >= 8) {
      visual.text(String(Math.round(hits)), x, y + 0.12, {
        color: '#ffffff',
        font: 0.35,
        opacity: 0.9,
        stroke: '#000000',
        strokeWidth: 0.08,
      });
    }
  }
}

function getSummary(room) {
  const mem = getMemory(room);
  const roadMem = getRoadMemory(room);
  const plannedInfrastructure = getPlannedInfrastructure(room);
  return {
    plannedInfrastructureSites: plannedInfrastructure.length,
    plannedInfrastructure,
    moves: Math.round(mem.totalMoves),
    trackedTiles: Object.keys(mem.tiles).length,
    pendingRoadSites: room.find(FIND_CONSTRUCTION_SITES)
      .filter(site => site.structureType === STRUCTURE_ROAD).length,
    roadSitesRecorded: roadMem.totalSites,
    roadsCompleted: roadMem.built.filter(record => !!record.completedAt).length,
    roadOutcomePending: roadMem.built.filter(record => !record.sampledAt).length,
    roadOutcomeSamples: roadMem.built.filter(record => !!record.sampledAt).length,
    candidateSampleTick: Number(mem.lastDashboardSnapshot) || null,
    candidateSampleAge: mem.lastDashboardSnapshot ? Math.max(0, Game.time - mem.lastDashboardSnapshot) : null,
    candidateCount: Array.isArray(mem.dashboardCandidates) ? mem.dashboardCandidates.length : 0,
    candidateTopScore: Array.isArray(mem.dashboardCandidates) && mem.dashboardCandidates.length
      ? mem.dashboardCandidates[0].score : null,
    decisionTileCount: Array.isArray(mem.dashboardDecisionTiles) ? mem.dashboardDecisionTiles.length : 0,
    decisionEventCount: mem.decisionEvents.length,
    latestDecisionTick: mem.decisionEvents.length ? mem.decisionEvents[mem.decisionEvents.length - 1].tick : null,
    decayInterval: DECAY_INTERVAL,
    aggregateDecayFactor: DECAY_FACTOR,
    tileDecayFactor: TILE_DECAY_FACTOR,
  };
}

function getProtectedWorkTiles(room) {
  const workTiles = {};
  if(room.name==='W19N23' && Game.shard?.name==='shard3') {
    for(const i of preview.walls.concat(room.memory.planner?.roadExclusions||[]))workTiles[(i%50)+':'+Math.floor(i/50)]=true;
    for(const s of room.find(FIND_STRUCTURES))if(s.structureType==='container')workTiles[s.pos.x+':'+s.pos.y]=true;
    for(const p of room.memory.planner?.core||[])workTiles[p.x+':'+p.y]=true;
  }
  const mark = pos => { if (pos) workTiles[pos.x + ':' + pos.y] = true; };
  room.find(FIND_SOURCES).forEach(source => {
    mark(source.pos);
    if(room.name==='W19N23' && Game.shard?.name==='shard3'){
      for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)workTiles[(source.pos.x+dx)+':'+(source.pos.y+dy)]=true;
    }
    const containers = source.pos.findInRange(FIND_STRUCTURES, 1, {
      filter: structure => structure.structureType === STRUCTURE_CONTAINER,
    });
    containers.forEach(container => mark(container.pos));
  });
  room.find(FIND_MINERALS).forEach(mineral => mark(mineral.pos));
  if (room.controller) mark(room.controller.pos);
  for (const name in Game.creeps) {
    const creep = Game.creeps[name];
    if (creep.room && creep.room.name === room.name && creep.memory.role === 'miner') {
      mark(creep.pos);
    }
  }
  return workTiles;
}

function getInfrastructure(room) {
  const structures = room.find(FIND_STRUCTURES);
  const roads = structures.filter(s => s.structureType === STRUCTURE_ROAD);
  const pendingRoads = room.find(FIND_CONSTRUCTION_SITES).filter(s => s.structureType === STRUCTURE_ROAD);
  const anchors = structures.filter(s =>
    s.structureType === STRUCTURE_SPAWN ||
    s.structureType === STRUCTURE_EXTENSION ||
    s.structureType === STRUCTURE_TOWER ||
    s.structureType === STRUCTURE_STORAGE ||
    s.structureType === STRUCTURE_TERMINAL ||
    s.structureType === STRUCTURE_LINK ||
    s.structureType === STRUCTURE_CONTAINER
  );
  // Pending sites remain visible in decisions, but cannot extend the live network.
  return { roads, anchors, pendingRoads:room.name==='W19N23' && Game.shard?.name==='shard3'?[]:pendingRoads };
}

function scoreConnectivity(x, y, infrastructure) {
  let adjacentRoad = false;
  let adjacentAnchor = false;
  let nearRoad = false;
  let nearAnchor = false;
  for (const road of infrastructure.roads.concat(infrastructure.pendingRoads || [])) {
    const range = Math.max(Math.abs(road.pos.x - x), Math.abs(road.pos.y - y));
    if (range <= 1) adjacentRoad = true;
    else if (range <= 2) nearRoad = true;
  }
  for (const anchor of infrastructure.anchors) {
    const range = Math.max(Math.abs(anchor.pos.x - x), Math.abs(anchor.pos.y - y));
    if (range <= 1) adjacentAnchor = true;
    else if (range <= 2) nearAnchor = true;
  }
  const withinTwoTiles = nearRoad || nearAnchor;
  return {
    connected: adjacentRoad || adjacentAnchor || withinTwoTiles,
    score: (adjacentRoad ? 100 : 0) + (adjacentAnchor ? 60 : 0) +
      (nearRoad ? 30 : 0) + (nearAnchor ? 15 : 0),
    adjacentRoad,
    adjacentAnchor,
    nearRoad,
    nearAnchor,
    withinTwoTiles,
  };
}

// Dry-run candidate scoring. Only repeatedly travelled, buildable, useful-connected tiles qualify.
function getRoadCandidates(room, limit) {
  if (!ownedRoom(room)) return [];
  const mem = getMemory(room);
  const policy = roadPolicy(room);
  const candidates = [];
  if (mem.totalMoves < MIN_TILE_HITS) return candidates;

  const workTiles = getProtectedWorkTiles(room);
  const terrain = room.getTerrain();
  const infrastructure = getInfrastructure(room);

  for (const key in mem.tiles) {
    const parts = key.split(':');
    const x = Number(parts[0]);
    const y = Number(parts[1]);
    const tile = mem.tiles[key];
    const share = tile.hits / mem.totalMoves;
    if (tile.hits < policy.minHits || share < policy.minShare) continue;
    if (!isRoadEligible(room, x, y, workTiles, terrain)) continue;

    const connection = scoreConnectivity(x, y, infrastructure);
    if (!connection.connected) continue;
    const trafficScore = Math.round(tile.hits * 10);
    const ageTicks = Math.max(0, Game.time - (tile.lastSeen || Game.time));
    const freshness = ageTicks <= DECAY_INTERVAL ? 'fresh' : ageTicks <= DECAY_INTERVAL * 4 ? 'cooling' : 'stale';
    const connectivityScore = connection.score;
    const score = trafficScore + connectivityScore;
    const reasons = ['repeated movement'];
    if (connection.adjacentRoad) reasons.push('adjacent to existing or pending road');
    if (connection.adjacentAnchor) reasons.push('adjacent to infrastructure');
    else if (connection.withinTwoTiles) reasons.push('within two tiles of infrastructure');
    candidates.push({
      x, y, hits: Math.round(tile.hits), share, score, ageTicks, freshness,
      trafficScore,
      connectivityScore,
      reasons,
      adjacentRoad: connection.adjacentRoad,
      adjacentInfrastructure: connection.adjacentAnchor,
    });
  }

  candidates.sort((a, b) => b.score - a.score || b.hits - a.hits);
  return candidates.slice(0, limit || 5);
}

function getPlannedInfrastructure(room) {
  const anchorTypes = [
    STRUCTURE_SPAWN, STRUCTURE_EXTENSION, STRUCTURE_TOWER, STRUCTURE_STORAGE,
    STRUCTURE_TERMINAL, STRUCTURE_LINK, STRUCTURE_CONTAINER,
  ];
  return room.find(FIND_CONSTRUCTION_SITES)
    .filter(site => anchorTypes.indexOf(site.structureType) !== -1)
    .slice(0, 20)
    .map(site => ({
      x: site.pos.x,
      y: site.pos.y,
      type: site.structureType,
    }));
}

// Keep normal confidence independent of the lower surplus share threshold.
function approved(candidate, history, policy) {
  if (!history || Game.time - history.lastSampleTick > CONFIDENCE_MAX_SAMPLE_GAP) return false;
  if (candidate.share >= MIN_TRAFFIC_SHARE && candidate.score >= MIN_AUTO_ROAD_SCORE &&
      (history.standardSamples == null ? history.samples : history.standardSamples) >= MIN_AUTO_ROAD_CONFIDENCE) return true;
  if (policy.expand && candidate.adjacentRoad && candidate.score >= policy.minScore &&
      history.extraRepeat && Game.time - history.lastSampleTick < policy.interval) return true;
  return policy.interval <= 100 && candidate.score >= SURPLUS_SCORE &&
    candidate.share >= SURPLUS_SHARE && history.freshRepeat === true &&
    Game.time - history.lastSampleTick < policy.interval;
}

function getDecisionTiles(room, candidates) {
  const mem = getMemory(room);
  const policy = roadPolicy(room);
  const candidateMap = {};
  (candidates || getRoadCandidates(room, MAX_TILES)).forEach(candidate => {
    candidateMap[candidate.x + ':' + candidate.y] = candidate;
  });
  const planned = getPlannedInfrastructure(room);
  const pendingRoads = room.find(FIND_CONSTRUCTION_SITES)
    .filter(site => site.structureType === STRUCTURE_ROAD);
  const decisions = [];
  const workTiles = getProtectedWorkTiles(room);
  const terrain = room.getTerrain();
  const infrastructure = getInfrastructure(room);

  for (const key in mem.tiles) {
    const tile = mem.tiles[key];
    const share = mem.totalMoves > 0 ? tile.hits / mem.totalMoves : 0;
    const parts = key.split(':');
    const x = Number(parts[0]);
    const y = Number(parts[1]);
    let state = '';
    let reason = '';
    let score = null;
    let confidenceSamples = 0;

    const ageTicks = Math.max(0, Game.time - (tile.lastSeen || Game.time));
    const freshness = ageTicks <= DECAY_INTERVAL ? 'fresh' : ageTicks <= DECAY_INTERVAL * 4 ? 'cooling' : 'stale';

    if (pendingRoads.some(site => site.pos.x === x && site.pos.y === y)) {
      state = 'pending';
      reason = 'Road construction site is awaiting completion';
    } else if (infrastructure.roads.some(road => road.pos.x === x && road.pos.y === y)) {
      state = 'built';
      reason = 'Road is completed on this tile';
    } else if (tile.hits < policy.minHits) {
      state = 'insufficient-evidence';
      reason = 'Effective movement evidence is below ' + policy.minHits + ' weighted hits';
    } else if (share < policy.minShare) {
      state = 'below-share';
      reason = 'Weighted room traffic share is below ' + (policy.minShare * 100).toFixed(2) + '%';
    } else {
      const candidate = candidateMap[key];
      const history = mem.candidateHistory[key];
      confidenceSamples = history ? history.samples || 1 : 0;
      if (candidate) {
        score = candidate.score;
        if (approved(candidate, history, policy)) {
          state = 'approved';
          reason = 'Score and repeated-confidence requirements passed';
        } else if (confidenceSamples >= 2) {
          state = 'emerging';
          reason = candidate.score < policy.minScore
            ? 'Connected candidate is below the automatic score threshold'
            : policy.interval <= 100 ? 'Waiting for a new visit between surplus reviews' : 'Candidate needs one more qualifying confidence snapshot';
        } else {
          state = 'candidate';
          reason = candidate.score < policy.minScore
            ? 'Connected candidate is below the automatic score threshold'
            : 'Waiting for repeated confidence observations';
        }
      } else if (!isRoadEligible(room, x, y, workTiles, terrain)) {
        state = 'blocked';
        reason = 'Protected work tile, wall, occupied tile or construction site';
      } else {
        const connection = scoreConnectivity(x, y, infrastructure);
        if (!connection.connected) {
          const awaitsPlanned = planned.some(site =>
            Math.max(Math.abs(site.x - x), Math.abs(site.y - y)) <= 1);
          state = awaitsPlanned ? 'waiting' : 'disconnected';
          reason = awaitsPlanned
            ? 'Waiting for adjacent planned infrastructure to be completed'
            : 'More than two tiles from completed roads or infrastructure';
        } else {
          state = 'candidate';
          reason = 'Eligible traffic tile; awaiting candidate refresh';
        }
      }
    }

    decisions.push({
      x, y, hits: Math.round(tile.hits), share, score, ageTicks, freshness,
      confidenceSamples, state, reason,
    });
  }

  const priority = { approved: 0, pending: 1, built: 2, emerging: 3, candidate: 4, waiting: 5, disconnected: 6, blocked: 7, 'below-share': 8, 'insufficient-evidence': 9 };
  decisions.sort((a, b) => (priority[a.state] - priority[b.state]) || (b.hits - a.hits));
  return decisions.slice(0, MAX_TILES);
}

function appendDecisionEvent(mem, event) {
  mem.decisionEvents = Array.isArray(mem.decisionEvents) ? mem.decisionEvents : [];
  mem.decisionEvents.push(Object.assign({ tick: Game.time }, event));
  if (mem.decisionEvents.length > MAX_DECISION_EVENTS) {
    mem.decisionEvents.splice(0, mem.decisionEvents.length - MAX_DECISION_EVENTS);
  }
}

function compactDecision(tile) {
  return {
    x: tile.x, y: tile.y, state: tile.state, reason: tile.reason,
    hits: tile.hits, share: tile.share, score: tile.score,
    ageTicks: tile.ageTicks, freshness: tile.freshness,
    confidenceSamples: tile.confidenceSamples,
  };
}

function recordCandidateSnapshot(room) {
  if (!ownedRoom(room)) return false;
  const mem = getMemory(room);
  const policy = roadPolicy(room);
  if (Game.time - (mem.lastDashboardSnapshot || 0) < (policy.interval <= 100 ? policy.interval : CONFIDENCE_SAMPLE_INTERVAL)) {
    // Older Memory versions predate dashboardDecisionTiles. Backfill the first
    // decision overlay immediately without consuming a confidence sample.
    if (Array.isArray(mem.dashboardDecisionTiles)) return false;
    const existingCandidates = Array.isArray(mem.dashboardCandidates)
      ? mem.dashboardCandidates : getRoadCandidates(room, MAX_TILES);
    mem.dashboardDecisionTiles = getDecisionTiles(room, existingCandidates);
    return true;
  }

  const candidates = getRoadCandidates(room, MAX_TILES);
  const history = mem.candidateHistory;
  candidates.forEach(candidate => {
    const key = candidate.x + ':' + candidate.y;
    const previous = history[key];
    const continuous = previous &&
      Game.time - previous.lastSampleTick <= CONFIDENCE_MAX_SAMPLE_GAP;
    const samples = continuous ? Math.min(6, (previous.samples || 1) + 1) : 1;
    const firstSampleTick = continuous ? previous.firstSampleTick : Game.time;
    const priorStandard = continuous ? (previous.standardSamples == null ? previous.samples : previous.standardSamples) : 0;
    const standardSamples = mem.tiles[key].hits >= MIN_TILE_HITS && candidate.share >= MIN_TRAFFIC_SHARE ? Math.min(6, (priorStandard || 0) + 1) : 0;
    const surplusSample = policy.interval <= 100 && mem.tiles[key].hits >= MIN_TILE_HITS &&
      candidate.share >= SURPLUS_SHARE && candidate.score >= SURPLUS_SCORE;
    const extraSample = !!policy.expand && candidate.adjacentRoad && candidate.score >= policy.minScore && candidate.ageTicks <= policy.interval;
    const seen = mem.tiles[key].lastSeen;
    const revisited = !!previous &&
      Game.time - previous.lastSampleTick >= policy.interval &&
      Game.time - previous.lastSampleTick < 2 * policy.interval &&
      seen > previous.lastSampleTick && seen <= Game.time;
    history[key] = {
      standardSamples, surplusSample, extraSample,
      freshRepeat: surplusSample && revisited && previous.surplusSample === true,
      extraRepeat: extraSample && revisited && previous.extraSample === true,
      samples,
      firstSampleTick,
      lastSampleTick: Game.time,
      lastHits: candidate.hits,
      lastShare: candidate.share,
    };
    candidate.confidenceSamples = samples;
    candidate.confidenceLabel = samples >= 3 ? 'repeated' : samples === 2 ? 'emerging' : 'new';
    candidate.confidenceWindowTicks = Game.time - firstSampleTick;
  });

  Object.keys(history).forEach(key => {
    if (Game.time - (history[key].lastSampleTick || 0) > CONFIDENCE_STALE_TICKS) delete history[key];
  });
  let keys = Object.keys(history);
  if (keys.length > MAX_CONFIDENCE_RECORDS) {
    keys.sort((a, b) => history[a].lastSampleTick - history[b].lastSampleTick);
    keys.slice(0, keys.length - MAX_CONFIDENCE_RECORDS).forEach(key => delete history[key]);
  }

  mem.dashboardCandidates = candidates.slice(0, 10);
  mem.dashboardDecisionTiles = getDecisionTiles(room, candidates);
  const counts = {};
  mem.dashboardDecisionTiles.forEach(tile => { counts[tile.state] = (counts[tile.state] || 0) + 1; });
  const ranked = mem.dashboardDecisionTiles.slice().sort((a, b) =>
    (Number(b.score) || 0) - (Number(a.score) || 0) || b.hits - a.hits);
  appendDecisionEvent(mem, {
    type: 'road_review',
    totalMoves: Math.round(mem.totalMoves),
    trackedTiles: Object.keys(mem.tiles).length,
    candidateCount: candidates.length,
    stateCounts: counts,
    leadingOptions: ranked.filter(tile => ['approved', 'emerging', 'candidate'].includes(tile.state))
      .slice(0, 3).map(compactDecision),
    deferredOptions: ranked.filter(tile => !['approved', 'emerging', 'candidate', 'built', 'pending'].includes(tile.state))
      .slice(0, 3).map(compactDecision),
    policy: { minHits: policy.minHits, minShare: policy.minShare,
      minScore: policy.minScore, minConfidence: MIN_AUTO_ROAD_CONFIDENCE,
      decayInterval: DECAY_INTERVAL, tileDecayFactor: TILE_DECAY_FACTOR,
      aggregateDecayFactor: DECAY_FACTOR },
  });
  mem.lastDashboardSnapshot = Game.time;
  return true;
}

function getConstructionSiteCounts(room) {
  const globalSites = Game.constructionSites
    ? Object.keys(Game.constructionSites).length
    : Object.keys(Game.rooms).reduce((sum, roomName) =>
      sum + Game.rooms[roomName].find(FIND_CONSTRUCTION_SITES).length, 0);
  const globalRoadSites = Game.constructionSites
    ? Object.keys(Game.constructionSites).filter(id =>
      Game.constructionSites[id].structureType === STRUCTURE_ROAD).length
    : Object.keys(Game.rooms).reduce((sum, roomName) =>
      sum + Game.rooms[roomName].find(FIND_CONSTRUCTION_SITES)
        .filter(site => site.structureType === STRUCTURE_ROAD).length, 0);
  const roomSites = room.find(FIND_CONSTRUCTION_SITES).length;
  const roomRoadSites = room.find(FIND_CONSTRUCTION_SITES)
    .filter(site => site.structureType === STRUCTURE_ROAD).length;
  return { globalSites, globalRoadSites, roomSites, roomRoadSites };
}

function roadPolicy(room) {
  const surplus = room.memory.economicPolicy && room.memory.economicPolicy.state === 'surplus' &&
    room.energyCapacityAvailable > 0 && room.energyAvailable >= room.energyCapacityAvailable * 0.8 &&
    room.controller.ticksToDowngrade >= 3000;
  // Only expand the road frontier with current, protected W19N23 surplus.
  const budget = room.memory.defensiveBudget;
  const expand = surplus && room.name === 'W19N23' && Game.shard?.name === 'shard3' &&
    budget?.tick === Game.time && budget.enabled && room.energyAvailable === room.energyCapacityAvailable &&
    room.memory.defensiveObjective?.tier !== 'emergency' &&
    room.memory.economicPolicy.forecast?.accessible >= 2000 &&
    !room.find(FIND_CONSTRUCTION_SITES).length;
  if (expand) return { expand:true, minHits:4, minShare:0.0008, minScore:150,
    interval:25, batch:6, pending:20, roomLimit:50, roomReserve:5 };
  return surplus ? { minHits:MIN_TILE_HITS, minShare: SURPLUS_SHARE, minScore: SURPLUS_SCORE, interval: 100, batch: 6, pending: 20, roomLimit: 50, roomReserve: 5 } :
    { minHits:MIN_TILE_HITS, minShare: MIN_TRAFFIC_SHARE, minScore: MIN_AUTO_ROAD_SCORE, interval: ROAD_PLAN_INTERVAL, batch: MAX_ROADS_PER_INTERVAL, pending: MAX_PENDING_ROAD_SITES,
      roomLimit: ROOM_SITE_LIMIT, roomReserve: ROOM_SITE_RESERVE };
}

function pendingRoadLimits(room) {
  const p=room.memory.economicPolicy;
  const healthy=p?.state==='surplus' && !p.candidate && p.forecast && p.forecast.reserve===0 && !p.forecast.emergency && !p.forecast.deliveryRisk && !p.forecast.miningRisk && !p.forecast.refillOverdue && room.energyAvailable===room.energyCapacityAvailable && room.controller.ticksToDowngrade>=3000;
  if(!healthy)return {essential:4,optional:0};
  if(room.controller.level===3)return {essential:12,optional:4};
  if(room.controller.level>=7)return {essential:30,optional:10};
  return {essential:24,optional:8};
}

function classifyPendingRoads(sites,essential={}) {
  let core=0,optional=0;
  for(const site of sites)if(site.structureType==='road'){
    if(essential[site.pos.x+':'+site.pos.y])core++;else optional++;
  }
  return {essential:core,optional};
}
function hasConstructionCapacity(room, additionalSites) {
  const policy = roadPolicy(room);
  const counts = getConstructionSiteCounts(room);
  const pending = additionalSites || 0;
  const scoped=room.name==='W19N23' && Game.shard?.name==='shard3';
  const limit=scoped?pendingRoadLimits(room).optional:policy.pending;
  return counts.globalSites + pending < GLOBAL_SITE_LIMIT - GLOBAL_SITE_RESERVE &&
    counts.roomSites + pending < policy.roomLimit - policy.roomReserve &&
    counts.globalRoadSites + pending < (scoped ? pendingRoadLimits(room).essential+limit : limit) &&
    (scoped?classifyPendingRoads(room.find(FIND_CONSTRUCTION_SITES),room.memory.planner?.essentialRoadSites).optional:counts.roomRoadSites) + pending < limit;
}

function recordRoadSite(room, candidate) {
  const mem = getRoadMemory(room);
  mem.built.push({
    x: candidate.x,
    y: candidate.y,
    siteCreatedAt: Game.time,
    trafficBefore: candidate.hits,
    shareBefore: candidate.share,
    score: candidate.score,
    confidenceSamples: candidate.confidenceSamples,
    confidenceLabel: candidate.confidenceLabel,
    sampledAt: 0,
    trafficAfter: null,
    roadHits: null,
  });
  if (mem.built.length > MAX_ROAD_RECORDS) mem.built.splice(0, mem.built.length - MAX_ROAD_RECORDS);
  mem.totalSites++;
}

function sampleBuiltRoads(room) {
  const mem = getRoadMemory(room);
  for (const record of mem.built) {
    const structures = room.lookForAt(LOOK_STRUCTURES, record.x, record.y);
    const road = structures.find(s => s.structureType === STRUCTURE_ROAD);
    if (road && !record.completedAt) record.completedAt = Game.time;
    if (road) {
      record.roadHits = road.hits;
      record.roadHitsMax = road.hitsMax;
    }
    if (!record.sampledAt && Game.time - record.siteCreatedAt >= ROAD_OUTCOME_SAMPLE_AGE) {
      record.trafficAfter = Math.round((getMemory(room).tiles[record.x + ':' + record.y] || { hits: 0 }).hits);
      record.roadExistsAtSample = !!road;
      record.sampledAt = Game.time;
    }
  }
}

// Sample previously placed roads on a bounded cadence, even while construction is report-only.
function sampleRoadOutcomes(room) {
  if (!ownedRoom(room)) return false;
  const mem = getRoadMemory(room);
  if (Game.time - mem.lastOutcomeSample < REPORT_INTERVAL) return false;
  mem.lastOutcomeSample = Game.time;
  sampleBuiltRoads(room);
  return true;
}

function reportRoadResults(room) {
  const mem = getRoadMemory(room);
  if (Game.time - mem.lastReport < REPORT_INTERVAL) return;
  mem.lastReport = Game.time;
  const pending = mem.built.filter(record => !record.sampledAt).length;
  const sampled = mem.built.filter(record => record.sampledAt);
  const completed = mem.built.filter(record => !!record.completedAt).length;
  console.log(room.name + ' adaptive roads: ' + mem.totalSites + ' road sites placed, ' +
    pending + ' awaiting 5k-tick sample, ' + completed + ' confirmed completed. ' +
    'Traffic-before/after is a proxy, not a travel-time measurement.');
}

// Returns true when any eligible traffic candidate exists; retained for diagnostics and compatibility.
function hasRoadCandidates(room) {
  return getRoadCandidates(room, 1).length > 0;
}

function getApprovedRoadCandidates(room, limit) {
  if (!ownedRoom(room)) return [];
  const mem = getMemory(room);
  const policy = roadPolicy(room);
  return getRoadCandidates(room, MAX_TILES).filter(candidate => {
    const history = mem.candidateHistory[candidate.x + ':' + candidate.y];
    return approved(candidate, history, policy);
  }).map(candidate => {
    const history = mem.candidateHistory[candidate.x + ':' + candidate.y];
    candidate.extra = !!policy.expand && !history.freshRepeat && !(history.standardSamples >= 2 &&
      candidate.share >= MIN_TRAFFIC_SHARE && candidate.score >= MIN_AUTO_ROAD_SCORE);
    candidate.confidenceSamples = history.samples;
    candidate.confidenceLabel = 'repeated';
    candidate.confidenceWindowTicks = Game.time - history.firstSampleTick;
    return candidate;
  }).slice(0, limit || 5);
}

function roadCredit(room) {
  const p=room.memory.economicPolicy, defense=room.memory.defensiveBudget;
  const enabled=pendingRoadLimits(room).optional>0 && p.forecast.accessible>=2000 &&
    p.forecast.rate>0 && Game.time>=p.lastEvaluationTick && Game.time-p.lastEvaluationTick<=10 &&
    defense?.enabled && defense.tick===Game.time && room.memory.defensiveObjective?.tier!=='emergency' &&
    room.controller.level>=3 && (!Game.cpu || Game.cpu.bucket>=5000 && Game.cpu.getUsed()<Game.cpu.limit*.65);
  const previous=room.memory.roadConstruction;
  if(previous?.tick===Game.time){
    if(!enabled)previous.balance=0;
    return previous;
  }
  // Independent energy and worker ceilings. No credit for missed ticks or recovery.
  const rate=room.controller.level===3?1:2;
  return room.memory.roadConstruction={tick:Game.time,spent:0,
    balance:enabled?Math.min(50,rate+(previous?.tick===Game.time-1?previous.balance:0)):0};
}

function planEssential(room,policy,credit) {
  const planner=room.memory.planner, review=planner?.routeReview;
  if(!review || review.version!==2 || Game.time<review.tick || Game.time-review.tick>100)return false;
  const mem=getRoadMemory(room);
  if(!credit.balance || Game.time-mem.lastRun<policy.interval)return true;
  const sites=room.find(FIND_CONSTRUCTION_SITES);
  const tags=planner.essentialRoadSites||(planner.essentialRoadSites={});
  const pending=new Set(sites.filter(s=>s.structureType==='road').map(s=>s.pos.x+':'+s.pos.y));
  for(const k in tags)if(!pending.has(k)&&tags[k]!==Game.time)delete tags[k];
  const gaps=new Map();
  for(const route of review.routes){
    // Follow the road-preferring path only. Shortcuts still require traffic approval.
    const path=route.choices.find(c=>c.mode==='existing');
    if(!path)continue;
    for(const p of (path.pending||[]).concat(path.missing)){
      const k=p.x+':'+p.y;
      if(pending.has(k))tags[k]=Game.time;
      else gaps.set(k,p);
    }
  }
  if(!gaps.size)return false;
  const limits=pendingRoadLimits(room), counts=getConstructionSiteCounts(room);
  const slots=Math.min(policy.batch,limits.essential-classifyPendingRoads(sites,tags).essential,
    GLOBAL_SITE_LIMIT-GLOBAL_SITE_RESERVE-counts.globalSites,policy.roomLimit-policy.roomReserve-counts.roomSites,
    limits.essential+limits.optional-counts.globalRoadSites);
  if(slots<=0)return true;
  const terrain=room.getTerrain(), protectedTiles=getProtectedWorkTiles(room);
  const created=[];
  for(const [k,p] of gaps){
    if(created.length>=slots)break;
    if(!isRoadEligible(room,p.x,p.y,protectedTiles,terrain))continue;
    if(room.createConstructionSite(p.x,p.y,STRUCTURE_ROAD)!==OK)break;
    tags[k]=Game.time;
    const hits=getMemory(room).tiles[k]?.hits||0;
    recordRoadSite(room,{...p,hits,share:hits/Math.max(1,getMemory(room).totalMoves),confidenceLabel:'essential'});
    created.push(p);
  }
  if(!created.length){mem.lastRun=Game.time;return true;}
  mem.lastRun=Game.time;
  appendDecisionEvent(getMemory(room),{type:'road_construction',status:'sites_created',created,
    candidatesConsidered:gaps.size,limits:{maxPerInterval:policy.batch,intervalTicks:policy.interval,
      maxPendingGlobally:limits.essential+limits.optional}});
  return true;
}

function planAdaptiveRoads(room) {
  if (!ownedRoom(room)) return false;
  const policy = roadPolicy(room);
  sampleBuiltRoads(room);
  if(room.name==='W19N23' && Game.shard?.name==='shard3'){
    const credit=roadCredit(room);
    if(planEssential(room,policy,credit))return true;
    if(room.memory.planner?.infrastructureVersion && (!credit.balance ||
       room.memory.planner.routeReview?.version!==2 || Game.time-room.memory.planner.routeReview.tick>100))return false;
  }
  const candidates = getApprovedRoadCandidates(room, 10);
  if (candidates.length === 0) {
    reportRoadResults(room);
    return false;
  }

  const mem = getRoadMemory(room);
  if (Game.time - mem.lastRun < policy.interval) return true;
  mem.lastRun = Game.time;

  candidates.sort((a,b)=>Number(a.extra)-Number(b.extra));
  let built = 0;
  let deferredReason = null;
  const created = [];
  for (const candidate of candidates) {
    if (candidate.extra && built) break;
    if (built >= policy.batch) { deferredReason = 'Per-interval road-site limit reached'; break; }
    if (!hasConstructionCapacity(room, built)) { deferredReason = 'Construction-site reserve or pending-road cap reached'; break; }
    if (room.name==='W19N23' && Game.shard && Game.shard.name==='shard3' &&
        preview.walls.includes(candidate.y*50+candidate.x)) continue;
    const result = room.createConstructionSite(candidate.x, candidate.y, STRUCTURE_ROAD);
    if (result === OK) {
      recordRoadSite(room, candidate);
      created.push({ x: candidate.x, y: candidate.y, score: candidate.score,
        hits: candidate.hits, share: candidate.share, confidenceSamples: candidate.confidenceSamples });
      built++;
    } else {
      deferredReason = 'Screeps rejected construction site with result ' + result;
    }
  }
  appendDecisionEvent(getMemory(room), {
    type: 'road_construction',
    status: built > 0 ? 'sites_created' : 'deferred',
    candidatesConsidered: candidates.length,
    created,
    deferredReason,
    limits: { maxPerInterval: policy.batch, intervalTicks: policy.interval,
      maxPendingGlobally: policy.pending },
  });
  if (built > 0) {
    console.log(room.name + ' adaptive roads: created ' + built + ' site(s) from ' +
      candidates.length + ' repeated high-confidence candidate(s); score >= ' +
      policy.minScore + ', confidence >= ' + MIN_AUTO_ROAD_CONFIDENCE +
      ' snapshots, traffic share >= ' + (policy.minShare * 100).toFixed(2) +
      '%; cap ' + policy.batch + '/' + policy.interval +
      ' ticks and ' + policy.pending + ' pending globally.');
  }
  reportRoadResults(room);
  return true;
}

function reportCandidates(room) {
  const mem = getMemory(room);
  if (Game.time - mem.lastCandidateReport < REPORT_INTERVAL) return;
  mem.lastCandidateReport = Game.time;
  const candidates = getRoadCandidates(room, 3);
  if (candidates.length === 0) return;
  const summary = candidates.map(c =>
    c.x + ',' + c.y + ' (' + c.hits + ' weighted hits, ' + (c.share * 100).toFixed(1) +
    '%, score ' + c.score + ')'
  ).join('; ');
  console.log(room.name + ' traffic road candidates: ' + summary);
}

// Advisory geometry generated by scripts/defense-replay.js. Never used for site placement.
const preview = {"tick":84978194,"walls":[301,302,352,402,452,502,552,602,652,702,752,802,852,902,951,952,1097,1197,1247,1297,1347,1402,1452,1552,1597,1598,1602,1647,1652,1697,1702,1747,1752,1797,1801,1802,1847,1897],"gates":[1147,1502],"roads":[876,1029,993,1044,1095,1146,1147,1148,1062,1111,1160,1209,1258,1307,1356,1405,1454,1503,1502,1501],"core":[875,724],"conflicts":[]};
// Reuse reviews, never run pathfinding or mutate planner state while drawing.
function drawRoadOptions(room,v,settings,alpha,existing,sites,expired) {
  const control=settings.overlays.roads;
  const opacity=alpha*(control===false?0:typeof control==='number'?control:1);
  if(!opacity||expired())return;
  const taken=new Set(sites.map(s=>s.pos.y*50+s.pos.x));
  const planner=room.memory.planner, review=planner?.routeReview, traffic=room.memory.traffic;
  for(const p of planner?.core||[])taken.add(p.y*50+p.x);
  const fresh=(tick,limit)=>tick<=Game.time && Game.time-tick<=limit;
  const routes=review?.version===2 && fresh(review.tick,100)?review.routes:[];
  const full=settings.mode==='full';
  // Full mode includes alternatives unless the owner explicitly hides them.
  const factor=value=>value===false?0:typeof value==='number'?value:1;
  const alternatives=full?factor(settings.overlays.roadAlternatives):0;
  const cap=full?32:14;
  let count=0;
  function draw(p,kind,label) {
    const i=p.y*50+p.x;
    if(taken.has(i)||existing.has('road'+i)||count>=cap||expired())return false;
    taken.add(i);
    count++;
    const color={core:'#55eaff',ready:'#79ff9e',watch:'#ffc45b',option:'#c0a3ff'}[kind];
    if(kind==='core'){
      v.rect(p.x-.29,p.y-.29,.58,.58,{fill:'transparent',stroke:color,strokeWidth:.08,opacity});
      if(full && label)v.text(label,p.x,p.y+.13,{font:.38,color,backgroundColor:'#101827',opacity});
    }else{
      const solid=kind==='watch';
      v.circle(p.x,p.y,{radius:solid ? .14 : .29,fill:solid?color:'transparent',stroke:color,strokeWidth:.07,
        lineStyle:kind==='option'?'dashed':'solid',opacity:kind==='option'?opacity*alternatives:opacity});
    }
    return true;
  }
  const labels={source:'M',controller:'C',storage:'ST',extension:'E'};
  for(const route of routes){
    const path=route.choices.find(c=>c.mode==='existing');
    let label=labels[route.kind];
    for(const p of path?.missing||[]){
      if(count>=cap||expired())break;
      if(draw(p,'core',label))label=null;
    }
  }
  if(fresh(traffic?.lastDashboardSnapshot,500)){
    for(const q of traffic.dashboardDecisionTiles||[]){
      if(count>=cap||expired())break;
      if(q.state==='approved')draw(q,'ready');
      else if(full && (q.state==='candidate'||q.state==='emerging'))draw(q,'watch');
    }
  }
  if(alternatives && count<cap && !expired()){
    for(const route of routes)for(const choice of route.choices){
      if(choice.mode==='existing')continue;
      for(const p of choice.missing){
        if(count>=cap||expired())break;
        draw(p,'option');
      }
    }
  }
  const legend=opacity*factor(settings.overlays.legend);
  if(count && legend && !expired()){
    // Leave the energy panel (through x=15.2) and alerts (from x=34) clear.
    const key=(text,x,color,scale=1)=>{
      if(!expired())v.text(text,x,48.5,{align:'center',font:.45,color,backgroundColor:'#101827',
        backgroundPadding:.12,opacity:legend*scale});
    };
    key('□ essential',18,'#55eaff');
    key('○ approved',22,'#79ff9e');
    if(full)key('• considering',26,'#ffc45b');
    if(alternatives)key('◌ alternative',30.5,'#c0a3ff',alternatives);
  }
}

// Only the fixed home perimeter is cached. Capture it first, in an empty room
// stream, so unrelated visuals, progress and creep positions cannot be replayed.
let perimeterCache;
const perimeterTiles=[
  ...preview.walls.map(i=>[i,'constructedWall']),
  ...preview.roads.map(i=>[i,'road']),
  ...preview.gates.concat(preview.core).map(i=>[i,'rampart'])
];
function perimeter(v,existing,alpha,mark,expired){
  const canCache=typeof v.getSize==='function'&&typeof v.export==='function'&&
    typeof v.import==='function'&&v.getSize()===0;
  const signature=canCache && alpha+'|'+perimeterTiles.map(([i,type])=>{
    const s=existing.get(type+i);
    return !s?.hitsMax?0:worn(s,type)?1:2;
  }).join('');
  if(expired())return;
  if(canCache && perimeterCache?.signature===signature){
    v.import(perimeterCache.data);
    return;
  }
  for(const [i,type] of perimeterTiles){
    if(expired())return;
    mark(i,type);
  }
  if(canCache&&!expired()&&v.getSize()>0&&v.getSize()<32000){
    const data=v.export();
    if(typeof data==='string'&&data.length)perimeterCache={signature,data};
  }
}
function worn(s,type){
  return s.hits<(type==='road'?s.hitsMax*.5:Math.min(10000,s.hitsMax));
}

// Health is descriptive only. Missing traffic history is not evidence of disuse.
function drawCondition(room,v,structures,settings,alpha,expired) {
  if(settings.mode!=='full'||Game.cpu?.bucket<5000||expired())return;
  const opacity=name=>alpha*(settings.overlays[name]===false?0:
    typeof settings.overlays[name]==='number'?settings.overlays[name]:1);
  const traffic=room.memory.traffic?.tiles||{},review=room.memory.planner?.routeReview;
  const routes=review?.version===2&&review.tick<=Game.time&&Game.time-review.tick<=100?review.routes:[];
  const protectedRoads=new Set(room.name==='W19N23'&&Game.shard?.name==='shard3'?preview.roads:[]);
  for(const route of routes)for(const i of route.choices.find(c=>c.mode==='existing')?.completed||[])protectedRoads.add(i);
  const health=opacity('roadHealth'),delay=opacity('delays');
  if(health){
    const marks=[];
    let scan=0;
    for(const s of structures){
      if(++scan%16===0&&expired())return;
      if(s.structureType!=='road'||!(s.hitsMax>0)||!Number.isFinite(s.hits))continue;
      const {x,y}=s.pos,t=traffic[x+':'+y],ratio=s.hits/s.hitsMax;
      const core=protectedRoads.has(50*y+x);
      const recent=t&&t.lastSeen<=Game.time&&Game.time-t.lastSeen<=500;
      const quiet=!core&&recent&&t.hits>0&&t.hits<3;
      const priority=core&&ratio<=.25?0:ratio<=.35||recent&&t.hits>=5&&ratio<=.65?1:
        ratio<=.7?2:quiet?3:core||recent&&t.hits>=5?4:-1;
      if(priority>=0)marks.push({x,y,priority,ratio});
    }
    marks.sort((a,b)=>a.priority-b.priority||a.ratio-b.ratio);
    const palette=['#ff405e','#ff933e','#fcdc64','#9ba8ba','#56ed96'];
    for(const {x,y,priority,ratio} of marks.slice(0,40)){
      if(expired())return;
      v.rect(x-.34,y+.29,.68*Math.max(.1,ratio),.08,{fill:palette[priority],opacity:health*(priority===4 ? .5 : .9)});
    }
    if(marks.length&&opacity('legend')&&!expired())v.text('HP   Green OK · Yellow watch · Orange repair · Red critical · Grey light use',25,47.75,
      {font:.42,color:'#d4dfeb',backgroundColor:'#101827',opacity:opacity('legend')});
  }
  if(delay&&!expired()){
    let n=0;
    let checked=0;
    for(const coordinate in traffic){
      if(n>=6||(++checked%16===1&&expired()))break;
      const tile=traffic[coordinate];
      if(!(tile.hits>=4&&tile.unfatiguedTravelDelayTicks>=3&&tile.lastSeen<=Game.time&&Game.time-tile.lastSeen<=500))continue;
      const [x,y]=coordinate.split(':').map(Number);
      if(!(x>0&&x<49&&y>0&&y<49))continue;
      v.text('delay',x,y-.38,{font:.32,color:'#ffc45b',backgroundColor:'#101827',opacity:delay});
      n++;
    }
  }
  if(opacity('investment')&&!expired()){
    const rows=routes.filter(r=>r.investment?.investment>0&&Number.isFinite(r.investment.paybackTrips));
    if(rows.length){
      const r=rows[Math.floor(Game.time/25)%rows.length],q=r.investment;
      v.text(r.kind+' '+r.x+','+r.y+' · '+q.mode+' · est. '+q.paybackTrips+' trips to repay',25,2,
        {font:.45,color:'#c0a3ff',backgroundColor:'#101827',opacity:opacity('investment')});
    }
  }
}

function drawPlans(room, settings={mode:'full',opacity:0.45,overlays:{}}, allowance=.25) {
  if(settings.mode==='off'||settings.mode==='simple'||settings.overlays.plans===false)return;
  const alpha=settings.opacity*(typeof settings.overlays.plans==='number'?settings.overlays.plans:1);
  if (!alpha || !ownedRoom(room) || typeof RoomVisual === 'undefined') return;
  const cpu=Game.cpu;
  const start=cpu?.getUsed?.()||0;
  const expired=()=>cpu && (cpu.bucket<1000 || cpu.getUsed()>=Math.min(start+Math.min(.25,allowance),cpu.limit*0.8));
  if(expired())return;
  const v = new RoomVisual(room.name);
  if(v.getSize?.()>448000)return;
  const colors = { road:'#bc91ff', constructedWall:'#ff985b', rampart:'#50e2ff',
    storage:'#ff985b', link:'#65eaff', terminal:'#af90fa', tower:'#ff74c9', extension:'#fcdc64', container:'#6aea99', spawn:'#78aaff' };
  const structures=room.find(FIND_STRUCTURES);
  const existing = new Map(structures.map(s=>[s.structureType+(s.pos.y*50+s.pos.x),s]));
  const mark = (i,type) => {
    const s=existing.get(type+i);
    const damaged=s && worn(s,type);
    const x=i%50, y=Math.floor(i/50), color=s && s.hitsMax ? (damaged?'#ff405e':'#56ed96') : colors[type] || '#ffffff';
    if (type==='road') v.circle(x,y,{radius:0.12,fill:color,opacity:alpha*0.22});
    else v.rect(x-0.4,y-0.4,0.8,0.8,{fill:'transparent',stroke:color,strokeWidth:0.05,opacity:alpha*(s?0.57:0.22)});
  };
  const home=room.name==='W19N23'&&Game.shard?.name==='shard3';
  if(home)perimeter(v,existing,alpha,mark,expired);
  if(expired())return;
  const sites=room.find(FIND_CONSTRUCTION_SITES);
  for(const site of sites.slice(0,50)){
    if(expired())return;
    const p=site.pos;
    mark(p.y*50+p.x,site.structureType);
    v.text('+',p.x,p.y+.16,{font:.35,color:'#ffffff',opacity:alpha});
    if(site.progressTotal>0&&Number.isFinite(site.progress)&&settings.overlays.progress!==false){
      const opacity=alpha*(typeof settings.overlays.progress==='number'?settings.overlays.progress:1);
      const ratio=Math.min(1,Math.max(0,site.progress/site.progressTotal));
      v.rect(p.x-.4,p.y+.32,.8,.1,{fill:'#101827',opacity});
      if(ratio>0)v.rect(p.x-.4,p.y+.32,.8*ratio,.1,{fill:'#60edbc',opacity});
    }
  }
  drawRoadOptions(room,v,settings,alpha,existing,sites,expired);
  const core=room.memory?.planner?.core;
  if(Array.isArray(core)) for(const q of core.slice(0,30)) {
    if(expired())return;
    if(q.level && q.level!==room.controller.level+1)continue;
    mark(q.y*50+q.x,q.type);
    const symbol={storage:'ST',extension:'E',link:'L',tower:'T',terminal:'TM'}[q.type];
    if(symbol&&settings.mode==='full'&&(!Game.cpu||Game.cpu.bucket>=5000))
      v.text(symbol+q.level,q.x,q.y+.12,{font:.34,color:colors[q.type],opacity:alpha*.78});
  }
  drawCondition(room,v,structures,settings,alpha,expired);
  if(home && !expired()){
    preview.roads.filter(i=>!expired()&&existing.has('constructedWall'+i)).forEach(i=>v.circle(i%50,Math.floor(i/50),{radius:0.38,fill:'transparent',stroke:'#ff405e',strokeWidth:0.05,opacity:alpha}));
    if(expired())return;
    v.text('+ site   ·   ST storage   E extension   L link   T tower   ·   number = RCL',25,1.3,{font:0.45,backgroundColor:'#101827',opacity:alpha});
  }

}

module.exports = {
  preview, drawPlans,
  run, getSummary, getRoadCandidates, getDecisionTiles, reportCandidates, drawHeatmap,
  planAdaptiveRoads, getApprovedRoadCandidates, hasRoadCandidates, getRoadMemory, sampleRoadOutcomes,
  recordCandidateSnapshot, roadPolicy, pendingRoadLimits,
};

module.exports.classifyPendingRoads=classifyPendingRoads;
