'use strict';
const { generate } = require('./archive-road-routes');
const { compare } = require('./hybrid-road-preview');

// Budget and planned route tiles are explicit scenario inputs, not inferred
// from incomplete archived global construction counts.
function analyze(summary, roomName, routeTiles, budget) {
  const room = summary.rooms.find(r => r.room === roomName);
  if (!room || !Array.isArray(room.traffic?.decisionTiles)) throw new Error('Missing room decision evidence');
  const candidates = room.traffic.decisionTiles.filter(t => t.state === 'approved' &&
    Number.isFinite(t.score) && Number.isFinite(t.hits));
  const generated = routeTiles === null ? generate(room.layout) : null;
  const routes = generated ? generated.tiles : routeTiles;
  const result = compare(candidates, routes, budget);
  const roads = room.layout?.structures?.filter(s => s.type === 'road' && s.hitsMax > 0) || [];
  const existing = new Set(roads.map(s => s.x + ':' + s.y));
  const covered = routes.filter(p => existing.has(p.x + ':' + p.y)).length;
  return { routeCoverage: { plannedTiles: routes.length, existingRoadTiles: covered, missingRoadTiles: routes.length-covered, unreachable: generated ? generated.unreachable : null }, capturedAt: summary.capturedAt, room: roomName, economicState: room.economicState,
    approvedCount: candidates.length, budget, ...result,
    maintenance: { observedRoads: roads.length, belowOrAt20Percent: roads.filter(s => s.hits <= s.hitsMax * 0.2).length,
      missingHits: roads.reduce((n,s) => n + Math.max(0,s.hitsMax-s.hits),0) } };
}
module.exports = { analyze };
if (require.main === module) {
  const fs = require('node:fs');
  const [, , archive, room, routes, budget] = process.argv;
  console.log(JSON.stringify(analyze(JSON.parse(fs.readFileSync(archive,'utf8')),room,
    routes === 'auto' ? null : JSON.parse(fs.readFileSync(routes,'utf8')),Number(budget)),null,2));
}
