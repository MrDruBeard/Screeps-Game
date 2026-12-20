'use strict';
const { generate } = require('./archive-road-routes');
function simulate(room, budget, thresholds=[220,180,150]) {
  if (!Number.isSafeInteger(budget)||budget<0) throw new Error('Invalid budget');
  const routes=new Set(generate(room.layout).tiles.map(p=>p.x+':'+p.y));
  const tiles=room.traffic.decisionTiles;
  const approved=tiles.filter(t=>t.state==='approved'&&Number.isFinite(t.score));
  return thresholds.map(threshold=>{
    const additional=room.economicState==='surplus'?tiles.filter(t=>
      t.state==='emerging'&&t.freshness==='fresh'&&t.confidenceSamples>=2&&
      t.reason==='Connected candidate is below the automatic score threshold'&&
      Number.isFinite(t.score)&&t.score>=threshold&&routes.has(t.x+':'+t.y)):[];
    const selected=[...approved,...additional].sort((a,b)=>b.score-a.score||b.hits-a.hits).slice(0,budget);
    return {threshold,approvedCount:approved.length,additionalCount:additional.length,selected};
  });
}
module.exports={simulate};
