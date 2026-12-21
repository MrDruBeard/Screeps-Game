'use strict';

function priority(c) {
  if (c.getActiveBodyparts(HEAL)) return 4;
  if (c.getActiveBodyparts(RANGED_ATTACK)) return 3;
  if (c.getActiveBodyparts(ATTACK)) return 2;
  return c.getActiveBodyparts(WORK) || c.getActiveBodyparts(CLAIM) ? 1 : 0;
}

// One optional shot per 25 ticks, with the entire tower reserve available
// before firing. Reuse the structure scan and existing movement history.
function wornRoad(room, tower, structures) {
  if (room.name !== 'W19N23' || Game.time % 25 !== 0 || !room.memory ||
      room.memory.surplusSupport === false || !room.memory.economicPolicy ||
      room.memory.economicPolicy.state !== 'surplus' || !(room.energyCapacityAvailable > 0) ||
      !room.controller || !room.controller.my || !(room.controller.ticksToDowngrade >= 3000) ||
      tower.store[RESOURCE_ENERGY] !== tower.store.getCapacity(RESOURCE_ENERGY)) return null;
  const tiles = room.memory.traffic && room.memory.traffic.tiles;
  if (!tiles) return null;
  let best = null;
  for (const road of structures) {
    if (road.structureType !== STRUCTURE_ROAD || !(road.hits > 0 && road.hits <= road.hitsMax * 0.2)) continue;
    const tile = tiles[road.pos.x + ':' + road.pos.y];
    if (tile && tile.hits >= 5 && tile.lastSeen <= Game.time && Game.time - tile.lastSeen <= 500 &&
        (!best || road.hits / road.hitsMax < best.hits / best.hitsMax)) best = road;
  }
  return best;
}

// Runtime-only hysteresis, bounded by existing owned ramparts.
const rampartBatches = new Set();
function rampartTarget(structures) {
  const owned = structures.filter(s => s.structureType === 'rampart' && s.my && s.hits > 0);
  const ids = new Set(owned.map(s=>s.id));
  for (const id of rampartBatches) if (!ids.has(id)) rampartBatches.delete(id);
  for (const s of owned) {
    if (s.hits < Math.min(20000,s.hitsMax)) rampartBatches.add(s.id);
    if (s.hits >= Math.min(50000,s.hitsMax)) rampartBatches.delete(s.id);
  }
  return owned.filter(s => rampartBatches.has(s.id)).sort((a,b)=>a.hits-b.hits)[0];
}
function run(room) {
  const threats = room.find(FIND_HOSTILE_CREEPS)
    .sort((a,b) => priority(b) - priority(a) || a.hits - b.hits);
  const towers = room.find(FIND_MY_STRUCTURES, {
    filter: s => s.structureType === STRUCTURE_TOWER && s.isActive() &&
      s.store[RESOURCE_ENERGY] >= TOWER_ENERGY_COST
  });
  if (towers.length) {
    const patient = !threats.length && room.find(FIND_MY_CREEPS)
      .filter(c => c.hits < c.hitsMax).sort((a,b) => a.hits / a.hitsMax - b.hits / b.hitsMax)[0];
    // One maintenance shot per room. Leave at least 80% in the tower.
    const repairer = !threats.length && !patient && room.energyAvailable === room.energyCapacityAvailable &&
      towers.find(t => t.store[RESOURCE_ENERGY] - TOWER_ENERGY_COST >= t.store.getCapacity(RESOURCE_ENERGY) * 0.8);
    const managed = typeof room.fortCanSpend === 'function';
    const objective = room.fortRepair;
    const affordable = managed && objective && room.fortCanSpend(TOWER_ENERGY_COST);
    let repaired = false;
    if (repairer) {
      const structures = room.find(FIND_STRUCTURES);
      const fragile = managed ? affordable && room.memory.defensiveObjective?.tier === 'emergency' : room.fortRepair && room.fortRepair.structureType === 'rampart' && room.fortRepair.hits < 1000;
      const target = (fragile && room.fortRepair) || structures.filter(s =>
        (s.structureType === STRUCTURE_CONTAINER || (s.my && s.structureType === STRUCTURE_SPAWN)) &&
        s.hits < s.hitsMax * 0.2).sort((a,b) => a.hits / a.hitsMax - b.hits / b.hitsMax)[0] ||
        (managed ? affordable && objective : room.fortRepair && room.fortRepair.hits < 3000 && room.fortRepair) ||
        (() => {
          if (room.name !== 'W19N23' || !room.controller?.level) return wornRoad(room, repairer, structures);
          const m = require('infrastructureMaintenance');
          if (m.credit(room).balance < TOWER_ENERGY_COST) return null;
          return structures.filter(s => m.due(s,room) && !room.repairClaims?.has(s.id) &&
            repairer.pos.getRangeTo(s)<=10 && s.hitsMax-s.hits>=800)
            .sort((a,b)=>a.hits/a.hitsMax-b.hits/b.hitsMax)[0];
        })();
      if (target) {
        repaired = repairer.repair(target) === OK;
        if (repaired) room.repairClaims?.set(target.id,repairer.id);
        if (repaired && target.structureType==='road' && room.name==='W19N23' && room.controller?.level) require('infrastructureMaintenance').credit(room).balance-=TOWER_ENERGY_COST;
        if (repaired && managed && target === objective) {
          room.fortSpend(TOWER_ENERGY_COST,true);
          room.towerRampartRepair = target.id;
        }
      }
    }
    if ((!managed || (affordable && objective.structureType==='rampart')) && !repaired && !threats.length && !patient && room.name === 'W19N23' &&
        room.memory && room.memory.economicPolicy && room.memory.economicPolicy.state === 'surplus' &&
        room.energyAvailable === room.energyCapacityAvailable) {
      const tower = towers.find(t => t.store[RESOURCE_ENERGY] - TOWER_ENERGY_COST >= t.store.getCapacity(RESOURCE_ENERGY)*0.5);
      if (tower) {
        const target = managed ? objective : rampartTarget(room.find(FIND_STRUCTURES));
        if (target && tower.repair(target) === OK) {
          room.towerRampartRepair = target.id;
          room.repairClaims?.set(target.id,tower.id);
          if (managed) room.fortSpend(TOWER_ENERGY_COST,true);
        }
      }
    }
    for (const tower of towers) {
      if (threats.length) tower.attack(threats[0]);
      else if (patient) tower.heal(patient);
    }
  }
  return threats.filter(c => c.getActiveBodyparts(ATTACK) || c.getActiveBodyparts(RANGED_ATTACK))
    .map(c => ({ pos: c.pos, range: c.getActiveBodyparts(RANGED_ATTACK) ? 4 : 2 }));
}

function retreat(creep, hazards) {
  if (!hazards || creep.spawning || creep.memory.role === 'defender' ||
      !hazards.some(h => creep.pos.inRangeTo(h.pos, h.range))) return false;
  const escape = PathFinder.search(creep.pos, hazards, { flee:true, maxRooms:1, maxOps:500 });
  if (escape.path.length) creep.move(creep.pos.getDirectionTo(escape.path[0]));
  return true;
}

module.exports = { run, retreat, rampartTarget };
