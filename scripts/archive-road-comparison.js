'use strict';
const { compare } = require('./hybrid-road-preview');

// Budget and planned route tiles are explicit scenario inputs, not inferred
// from incomplete archived global construction counts.
function analyze(summary, roomName, routeTiles, budget) {
  const room = summary.rooms.find(r => r.room === roomName);
  if (!room || !Array.isArray(room.traffic?.decisionTiles)) throw new Error('Missing room decision evidence');
  const candidates = room.traffic.decisionTiles.filter(t => t.state === 'approved' &&
    Number.isFinite(t.score) && Number.isFinite(t.hits));
  const result = compare(candidates, routeTiles, budget);
  const roads = room.layout?.structures?.filter(s => s.type === 'road' && s.hitsMax > 0) || [];
  return { capturedAt: summary.capturedAt, room: roomName, economicState: room.economicState,
    approvedCount: candidates.length, budget, ...result,
    maintenance: { observedRoads: roads.length, belowOrAt20Percent: roads.filter(s => s.hits <= s.hitsMax * 0.2).length,
      missingHits: roads.reduce((n,s) => n + Math.max(0,s.hitsMax-s.hits),0) } };
}
module.exports = { analyze };
if (require.main === module) {
  const fs = require('node:fs');
  const [, , archive, room, routes, budget] = process.argv;
  console.log(JSON.stringify(analyze(JSON.parse(fs.readFileSync(archive,'utf8')),room,
    JSON.parse(fs.readFileSync(routes,'utf8')),Number(budget)),null,2));
}
