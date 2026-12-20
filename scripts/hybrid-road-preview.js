'use strict';

// Offline only. Caller supplies already eligible, confidence-approved candidates,
// planned route positions and the existing policy's available site budget.
function compare(candidates, routeTiles, budget) {
  if (!Number.isSafeInteger(budget) || budget < 0) throw new RangeError('Invalid site budget');
  const planned = new Set(routeTiles.map(p => p.x + ':' + p.y));
  const ranked = candidates.map(c => {
    const onRoute = planned.has(c.x + ':' + c.y);
    return { ...c, onRoute, hybridScore: c.score + (onRoute ? 50 : 0) };
  });
  const tie = (a,b) => b.hits - a.hits || a.x - b.x || a.y - b.y;
  const baseline = ranked.slice().sort((a,b) => b.score - a.score || tie(a,b)).slice(0,budget);
  const hybrid = ranked.slice().sort((a,b) => b.hybridScore - a.hybridScore || tie(a,b)).slice(0,budget);
  return { baseline, hybrid };
}
module.exports = { compare };
