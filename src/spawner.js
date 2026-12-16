const utils = require('utils');

const UNIT_COST = 200; // WORK + CARRY + MOVE

function bodyCost(body) {
  return body.reduce((sum, part) => sum + BODYPART_COST[part], 0);
}

function bodyGeneralist(energy) {
  const units = Math.min(Math.floor(energy / UNIT_COST), 5);
  const body = [];
  for (let i = 0; i < units; i++) body.push(WORK, CARRY, MOVE);
  return body;
}

// Up to 5 WORK (drains a source exactly) plus one MOVE
function bodyMiner(energy) {
  const work = Math.min(5, Math.floor((energy - 50) / 100));
  if (work < 1) return [];
  const body = [];
  for (let i = 0; i < work; i++) body.push(WORK);
  body.push(MOVE);
  return body;
}

function bodyHauler(energy) {
  const pairs = Math.min(12, Math.floor(energy / 100));
  const body = [];
  for (let i = 0; i < pairs; i++) body.push(CARRY);
  for (let i = 0; i < pairs; i++) body.push(MOVE);
  return body;
}

function creepsOf(room, role) {
  return _.filter(Game.creeps, c => c.memory.home === room.name && c.memory.role === role);
}

// Counts as "on duty" if still spawning or not about to die
function alive(c) {
  return c.spawning || c.ticksToLive > 50;
}

function hasContainer(source) {
  return (
    source.pos.findInRange(FIND_STRUCTURES, 1, {
      filter: s => s.structureType === STRUCTURE_CONTAINER,
    }).length > 0
  );
}

// Walking distance from spawn to a source (cached in room memory)
function sourceDistance(room, spawn, source) {
  room.memory.dist = room.memory.dist || {};
  if (room.memory.dist[source.id] === undefined) {
    const res = PathFinder.search(
      spawn.pos,
      { pos: source.pos, range: 1 },
      { plainCost: 2, swampCost: 5, maxRooms: 1 }
    );
    room.memory.dist[source.id] = res.incomplete ? 30 : res.path.length;
  }
  return room.memory.dist[source.id];
}

function builderCount(siteCount) {
  return siteCount === 0 ? 0 : siteCount > 5 ? 2 : 1;
}

function nextPlan(room, spawn, sources, containered, siteCount) {
  const cap = room.energyCapacityAvailable;

  // Early economy: generalists only
  if (!containered) {
    const wanted = [
      ['harvester', sources.length * 2],
      ['upgrader', 2],
      ['builder', builderCount(siteCount)],
    ];
    for (const [role, count] of wanted) {
      if (creepsOf(room, role).length < count) {
        return { role, body: bodyGeneralist(cap), memory: {} };
      }
    }
    return null;
  }

  // Miners: one per source
  const miners = creepsOf(room, 'miner').filter(alive);
  for (const source of sources) {
    if (!miners.some(m => m.memory.sourceId === source.id)) {
      return { role: 'miner', body: bodyMiner(cap), memory: { sourceId: source.id } };
    }
  }

  // Haulers: enough CARRY parts to move the sources' output, scaled by distance
  const needCarry = sources.reduce(
    (sum, s) => sum + Math.ceil(sourceDistance(room, spawn, s) * 0.4) + 1,
    0
  );
  const haveCarry = creepsOf(room, 'hauler')
    .filter(alive)
    .reduce((sum, h) => sum + h.body.filter(p => p.type === CARRY).length, 0);
  if (haveCarry < needCarry) {
    return { role: 'hauler', body: bodyHauler(cap), memory: {} };
  }

  // Upgraders scale up if the controller container is overflowing
  let upgraders = 2;
  const cc = utils.controllerContainer(room);
  if (cc) {
    const stored = cc.store[RESOURCE_ENERGY];
    if (stored > 1000) upgraders++;
    if (stored > 1800) upgraders++;
  }
  if (creepsOf(room, 'upgrader').length < upgraders) {
    return { role: 'upgrader', body: bodyGeneralist(cap), memory: {} };
  }

  if (creepsOf(room, 'builder').length < builderCount(siteCount)) {
    return { role: 'builder', body: bodyGeneralist(cap), memory: {} };
  }
  return null;
}

function trySpawn(room, spawn, plan) {
  if (!plan || plan.body.length === 0) return false;
  if (room.energyAvailable < bodyCost(plan.body)) return false; // wait until affordable

  const name = plan.role + '_' + Game.time;
  const memory = Object.assign({ role: plan.role, home: room.name }, plan.memory);
  const result = spawn.spawnCreep(plan.body, name, { memory });
  if (result === OK) console.log('Spawning', name, '(' + plan.body.length + ' parts)');
  return result === OK;
}

module.exports = {
  run(room) {
    const spawn = room.find(FIND_MY_SPAWNS).find(s => !s.spawning);
    if (!spawn) return;

    const sources = room.find(FIND_SOURCES);
    const siteCount = room.find(FIND_CONSTRUCTION_SITES).length;
    const containered = sources.length > 0 && sources.every(hasContainer);

    const harvesters = creepsOf(room, 'harvester').length;
    const haulers = creepsOf(room, 'hauler').length;

    // Emergency: nobody is moving energy to the spawn. Build whatever we can afford right now.
    const stalled = containered ? harvesters + haulers === 0 : harvesters === 0;
    if (stalled) {
      trySpawn(room, spawn, {
        role: 'harvester',
        body: bodyGeneralist(room.energyAvailable),
        memory: {},
      });
      return;
    }

    trySpawn(room, spawn, nextPlan(room, spawn, sources, containered, siteCount));
  },
};
