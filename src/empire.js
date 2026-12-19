'use strict';

// Advisory only. Never create sites, send resources, or execute orders here.
function perimeter(room, spawn) {
  const terrain = room.getTerrain();
  const critical = room.find(FIND_MY_STRUCTURES).filter(s =>
    ['spawn','tower','storage','terminal'].includes(s.structureType));
  const shields = critical.map(s => [s.pos.x,s.pos.y]);
  const candidates = [];
  for (let radius=4; radius<=8; radius++) {
    const {x,y} = spawn.pos;
    if (Math.min(x,y,49-x,49-y) < radius+2 ||
        critical.some(s => spawn.pos.getRangeTo(s.pos) >= radius)) continue;
    const ring = [];
    for (let i=-radius; i<radius; i++) {
      for (const [dx,dy] of [[i,-radius],[radius,i],[-i,radius],[-radius,-i]]) {
        if (!(terrain.get(x+dx,y+dy) & TERRAIN_MASK_WALL)) ring.push([x+dx,y+dy]);
      }
    }
    candidates.push({radius,ring});
  }
  candidates.sort((a,b) => a.ring.length-b.ring.length || b.radius-a.radius);
  return {shields, perimeter:candidates[0] || null};
}

function market(history) {
  const days = history.filter(d => Number.isFinite(d.avgPrice) && d.avgPrice > 0 && d.volume > 0)
    .sort((a,b) => a.date.localeCompare(b.date)).slice(-8);
  if (days.length < 8) return null;
  const latest = days.pop();
  const reference = days.reduce((sum,d)=>sum+d.avgPrice*d.volume,0) /
    days.reduce((sum,d)=>sum+d.volume,0);
  const change = Math.round(100*(latest.avgPrice/reference-1));
  return {date:latest.date, change, review:change >= 15 ? 'review sale' :
    change <= -15 ? 'review purchase' : 'hold'};
}

function run() {
  if (Game.time % 500 || Game.cpu.bucket < 3000) return;
  const owned = Object.values(Game.rooms).filter(room => room.controller && room.controller.my);
  if (!owned.length) return;
  const totals = {};
  for (const room of owned) {
    const spawn = room.find(FIND_MY_SPAWNS)[0];
    if (spawn) room.memory.fortificationPreview = perimeter(room, spawn);
    for (const depot of [room.storage,room.terminal]) {
      if (!depot) continue;
      for (const resource of Object.keys(depot.store)) {
        totals[resource] = (totals[resource] || 0) + depot.store[resource];
      }
    }
  }
  const empire = Memory.empire = {tick:Game.time, rooms:owned.length, totals};
  if (Game.market && Game.market.getHistory) {
    empire.energy = market(Game.market.getHistory(RESOURCE_ENERGY) || []);
  }
}

module.exports = {run, perimeter, market};
