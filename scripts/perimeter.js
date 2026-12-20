'use strict';
// Offline layout analysis only. Coordinates are encoded in terrainMap row order.
const {createHash} = require('node:crypto');
const pos = i => ({x:i%50,y:Math.floor(i/50)});
function id({x,y}) {
  if (![x,y].every(v=>Number.isInteger(v) && v>=0 && v<50)) throw Error('bad coordinate');
  return y*50+x;
}
const edge = i => Math.min(i%50,49-i%50,Math.floor(i/50),49-Math.floor(i/50));
function distance(a,b) {
  return Math.max(Math.abs(a%50-b%50),Math.abs(Math.floor(a/50)-Math.floor(b/50)));
}
const tiles=Array.from({length:2500},(_,i)=>i);
const near=tiles.map(i=>[-51,-50,-49,-1,1,49,50,51].map(d=>i+d)
  .filter(j=>j>=0 && j<2500 && distance(i,j)===1));
function flood(starts,allowed) {
  const costs=new Map();
  const queue=[];
  for (const i of starts) if (allowed(i)) { costs.set(i,0); queue.push(i); }
  for(let k=0;k<queue.length;k++) {
    const i=queue[k];
    for(const j of near[i]) if (!costs.has(j) && allowed(j)) {
      costs.set(j,costs.get(i)+1);
      queue.push(j);
    }
  }
  return costs;
}
// Weighted routes use existing roads, avoid costly swamps, and keep deterministic ties.
function routes(starts,allowed,weight) {
  const costs=new Map(),prev=new Map(),queue=[],pending=new Set();
  for(const i of starts) if(allowed(i)){costs.set(i,0);queue.push(i);pending.add(i);}
  for(let k=0;k<queue.length;k++){
    const i=queue[k];pending.delete(i);
    for(const j of near[i]) if(allowed(j)){
      const cost=costs.get(i)+weight(j);
      if(cost<(costs.get(j)??Infinity)){
        costs.set(j,cost);prev.set(j,i);
        if(!pending.has(j)){queue.push(j);pending.add(j);}
      }
    }
  }
  return {costs,prev};
}
function trace(i,prev){
  const path=[i];
  while(prev.has(i)){i=prev.get(i);path.push(i);}
  return path;
}
const directions=[
  ['north',i=>Math.floor(i/50)===0],['east',i=>i%50===49],
  ['south',i=>Math.floor(i/50)===49],['west',i=>i%50===0]
];
// Four sides maximum: retain the least-cost distinct assignment for each mask.
function assign(ranked){
  let states=new Map([[0,{cost:0,selected:[]}]]);
  const byGate=new Map();
  ranked.forEach((list,d)=>list.forEach(c=>{
    if(!byGate.has(c.i))byGate.set(c.i,[]);
    byGate.get(c.i).push({...c,d});
  }));
  for(const candidates of byGate.values()){
    const next=new Map(states);
    for(const [mask,state] of states) for(const c of candidates){
      const bit=1<<c.d;if(mask&bit)continue;
      const m=mask|bit,cost=state.cost+c.cost;
      if(cost<(next.get(m)?.cost??Infinity))next.set(m,{cost,selected:[...state.selected,c]});
    }
    states=next;
  }
  return states.get((1<<ranked.length)-1);
}
function plan(layout,{reserve=[],surplusWindows=0,spareSites=0}={}) {
  const {terrainMap,structures,controller,sources,creeps,sites,minerals=[]}=layout;
  if(typeof terrainMap!=='string'|| !/^[012]{2500}$/.test(terrainMap) ||
     ![structures,sources,creeps,sites,minerals,reserve].every(a=>Array.isArray(a)&&a.length<=2500))
    throw Error('invalid layout');
  const spawn=structures.find(s=>s.type==='spawn');
  if(!spawn || !controller || !sources.length) throw Error('missing core');
  const natural=i=>terrainMap[i]==='1';
  const proposedWalls=new Set(sites.filter(s=>s.type==='constructedWall').map(id));
  const built=new Set(), roads=new Set(), solid=new Set(), important=new Set();
  for(const s of [...structures,...sites]) {
    const i=id(s);
    if(s.type==='constructedWall') {built.add(i);continue;}
    if(s.type==='road') roads.add(i);
    else if(!['container','rampart'].includes(s.type)) solid.add(i);
    if(s.type!=='terminalNode') important.add(i);
  }
  for(const s of [controller,...sources,...minerals]) solid.add(id(s));
  for(const s of [controller,...sources,...creeps,...reserve]) important.add(id(s));
  const walk=i=>!natural(i)&&!built.has(i)&&!solid.has(i);
  const start=near[id(spawn)].filter(walk);
  const exits=tiles.filter(i=>!edge(i)&&!natural(i));
  const reserved=new Set(reserve.map(id));
  const routeWalk=i=>walk(i)&&!reserved.has(i);
  const weight=i=>roads.has(i)?1:terrainMap[i]==='2'?10:2;
  const baseline=flood(start,routeWalk);
  const useful=directions.map(([direction,onSide])=>({direction,exits:exits.filter(i=>onSide(i)&&
    directions.filter(([,side])=>side(i)).length===1&&baseline.has(i))})).filter(d=>d.exits.length);
  const fingerprint=createHash('sha256').update(JSON.stringify([terrainMap,
    structures.map(s=>[id(s),s.type]).sort(),sites.map(s=>[id(s),s.type]).sort(),id(controller),
    sources.map(id).sort(),minerals.map(id).sort(),reserve.map(id).sort()])).digest('hex');
  const blocked=reason=>({fingerprint,status:'blocked',reason,batch:[]});
  if(creeps.some(c=>natural(id(c)))) return blocked('worker on wall terrain');
  if([...important].some(i=>edge(i)<3)) return blocked('insufficient border clearance');
  if(reserve.some(s=>!walk(id(s)))) return blocked('unusable reserve');
  if(!useful.length) return blocked('no reachable exit direction');
  const candidates=[];
  // Buffer infrastructure and travel lanes. Flood from all exits, including diagonals.
  // Existing walls never substitute for terrain in the hostile flood.
  let growth=new Set(important);
  const contours=[];
  for(let radius=1;radius<=5;radius++) {
    const next=new Set(growth);
    for(const i of growth) for(const j of near[i]) next.add(j);
    growth=next;
    if(radius<2 || [...growth].some(i=>edge(i)<2)) continue;
    contours.push({core:growth,radius});
  }
  // Interior beyond each exit band is protected. Natural walls close empty sides.
  const fromExit=flood(exits,i=>!natural(i));
  for(let depth=2;depth<=5;depth++){
    for(const metric of [edge,i=>fromExit.get(i)??Infinity]){
      const core=new Set(tiles.filter(i=>metric(i)>=depth));
      if([...important].every(i=>metric(i)>depth))contours.push({core,radius:null,depth});
    }
  }
  for(const {core,radius,depth} of contours){
    const outside=flood(exits,i=>!natural(i)&&!core.has(i));
    const ring=[...core].filter(i=>!natural(i)&&near[i].some(j=>outside.has(j))).sort((a,b)=>a-b);
    if (ring.some(i=>!edge(i)||fromExit.get(i)<2||solid.has(i)||proposedWalls.has(i))) continue;
    const barrier=new Set(ring);
    const inside=flood(start,i=>walk(i)&&!barrier.has(i)&&!outside.has(i));
    if([...important].some(i=>walk(i)?!inside.has(i):!near[i].some(j=>inside.has(j)))) continue;
    const innerRoutes=routes(start,i=>inside.has(i)&&routeWalk(i),weight);
    const ranked=useful.map(({direction,exits})=>{
      const targets=new Set(exits);
      const outerRoutes=routes(exits,i=>outside.has(i)&&routeWalk(i)&&(edge(i)>0||targets.has(i)),weight);
      const choices=[];
      for(const i of ring){
        if(!routeWalk(i))continue;
        // Require a straight, roadable crossing. A diagonal is legal in Screeps.
        let best;
        for(const a of near[i]){
          const b=2*i-a;
          if(!innerRoutes.costs.has(a)||!near[i].includes(b)||!outerRoutes.costs.has(b))continue;
          const diagonal=[49,51].includes(Math.abs(a-i));
          const clearance=near[i].filter(j=>!routeWalk(j)).length;
          const cost=innerRoutes.costs.get(a)+outerRoutes.costs.get(b)+weight(i)
            +(diagonal?4:0)+clearance*4;
          if(!best||cost<best.cost)best={a,b,cost};
        }
        if(!best)continue;
        const {a,b,cost}=best;
        const path=[...trace(a,innerRoutes.prev).reverse(),i,...trace(b,outerRoutes.prev)];
        choices.push({i,direction,path,cost});
      }
      return choices;
    });
    const assignment=assign(ranked);
    if(!assignment)continue;
    const selected=assignment.selected.sort((a,b)=>a.d-b.d);
    const gates=selected.map(c=>c.i);
    const retained=ring.filter(i=>built.has(i));
    const walls=ring.filter(i=>!built.has(i)&&!gates.includes(i));
    const buffer=[...inside.keys()].filter(i=>!important.has(i)).length;
    const score=walls.length+retained.length+assignment.cost;
    candidates.push({depth,radius,gates,walls,retained,buffer,score,selected});
  }
  candidates.sort((a,b)=>a.score-b.score||b.buffer-a.buffer);
  if(!candidates.length) return blocked('no connected enclosure with useful exit access');
  const {depth,radius,gates,walls,retained,buffer,selected}=candidates[0];
  const stages=[
    gates.map(i=>({...pos(i),type:'rampart',public:false})),
    walls.map(i=>({...pos(i),type:'constructedWall'}))
  ];
  const accessRoutes=selected.map(c=>({direction:c.direction,gate:pos(c.i),path:c.path.map(pos)}));
  const accessRoads=[...new Set(selected.flatMap(c=>c.path))].filter(i=>edge(i)>0&&!roads.has(i))
    .map(i=>({...pos(i),type:'road',terrain:terrainMap[i]==='2'?'swamp':'plain'}));
  // Check the final road network independently of candidate scoring.
  const paved=new Set([...roads,...accessRoads.map(id)]);
  const closed=new Set([...walls,...retained]);
  for(const {path,i} of selected){
    const k=path.indexOf(i);
    if(k<1||k>=path.length-1||path[k-1]+path[k+1]!==2*i||
      path.some((j,n)=>!routeWalk(j)||closed.has(j)||(n>0&&!near[path[n-1]].includes(j))||
        (n<path.length-1&&(!edge(j)||!paved.has(j)))))
      return blocked('incomplete gate road');
  }
  const constructionOrder=[accessRoads,...stages];
  const budget=Number.isSafeInteger(surplusWindows)&&surplusWindows>=2 &&
    Number.isSafeInteger(spareSites)&&spareSites>0 ? Math.min(3,spareSites):0;
  return {status:'proposal',fingerprint,radius,depth,buffer,stages,retained:retained.map(pos),
    accessRoutes,accessRoads,constructionOrder,activationHold:true,
    batch:retained.length?[]:constructionOrder.flat().slice(0,budget)};
}
module.exports={plan};
