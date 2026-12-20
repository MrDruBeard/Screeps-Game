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
  const fingerprint=createHash('sha256').update(JSON.stringify([terrainMap,
    structures.map(s=>[id(s),s.type]).sort(),sites.map(s=>[id(s),s.type]).sort(),id(controller),
    sources.map(id).sort(),minerals.map(id).sort(),reserve.map(id).sort()])).digest('hex');
  const blocked=reason=>({fingerprint,status:'blocked',reason,batch:[]});
  if(creeps.some(c=>natural(id(c)))) return blocked('worker on wall terrain');
  if([...important].some(i=>edge(i)<3)) return blocked('insufficient border clearance');
  if(reserve.some(s=>!walk(id(s)))) return blocked('unusable reserve');
  const candidates=[];
  // Buffer infrastructure and travel lanes. Flood from all exits, including diagonals.
  // Existing walls never substitute for terrain in the hostile flood.
  let core=new Set(important);
  for(let radius=1;radius<=5;radius++) {
    const next=new Set(core);
    for(const i of core) for(const j of near[i]) next.add(j);
    core=next;
    if(radius<2 || [...core].some(i=>edge(i)<2)) continue;
    const outside=flood(exits,i=>!natural(i)&&!core.has(i));
    const ring=[...core].filter(i=>!natural(i)&&near[i].some(j=>outside.has(j))).sort((a,b)=>a-b);
    if (ring.some(i=>solid.has(i)||proposedWalls.has(i))) continue;
    const barrier=new Set(ring);
    const inside=flood(start,i=>walk(i)&&!barrier.has(i)&&!outside.has(i));
    if([...important].some(i=>walk(i)?!inside.has(i):!near[i].some(j=>inside.has(j)))) continue;
    const external=flood(exits,i=>walk(i)&&outside.has(i));
    const choices=[];
    for(const i of ring) {
      if(!walk(i)) continue;
      const a=near[i].filter(j=>inside.has(j)), b=near[i].filter(j=>external.has(j));
      if(!a.length||!b.length) continue;
      const route=Math.min(...a.map(j=>inside.get(j)))+Math.min(...b.map(j=>external.get(j)));
      const road=near[i].some(j=>roads.has(j)||near[j].some(k=>roads.has(k)));
      choices.push({i,score:route-(road?6:0)});
    }
    choices.sort((a,b)=>a.score-b.score||a.i-b.i);
    const directions=[i=>Math.floor(i/50)===0,i=>i%50===49,i=>Math.floor(i/50)===49,i=>i%50===0];
    const selected=new Map();
    for(const [direction,onSide] of directions.entries()) {
      const side=flood(exits.filter(onSide),i=>walk(i)&&outside.has(i));
      const ranked=choices.filter(c=>near[c.i].some(j=>side.has(j))).map(c=>({
        ...c, cost:Math.min(...near[c.i].filter(j=>side.has(j)).map(j=>side.get(j)))+
          Math.min(...near[c.i].filter(j=>inside.has(j)).map(j=>inside.get(j)))+
          (near[c.i].some(j=>roads.has(j))?-6:0)
      })).sort((a,b)=>a.cost-b.cost||a.i-b.i);
      if(ranked.length) selected.set(direction,ranked[0]);
    }
    if(!selected.size) continue;
    const gates=[...new Set([...selected.values()].map(c=>c.i))];
    const retained=ring.filter(i=>built.has(i));
    const walls=ring.filter(i=>!built.has(i)&&!gates.includes(i));
    const buffer=[...inside.keys()].filter(i=>!important.has(i)).length;
    const score=walls.length+retained.length+[...selected.values()].reduce((sum,c)=>sum+c.cost,0);
    candidates.push({radius,gates,walls,retained,buffer,score});
  }
  candidates.sort((a,b)=>a.score-b.score||b.buffer-a.buffer);
  if(!candidates.length) return blocked('no connected enclosure with useful exit access');
  const {radius,gates,walls,retained,buffer}=candidates[0];
  const stages=[
    gates.map(i=>({...pos(i),type:'rampart',public:false})),
    walls.map(i=>({...pos(i),type:'constructedWall'}))
  ];
  const budget=Number.isSafeInteger(surplusWindows)&&surplusWindows>=2 &&
    Number.isSafeInteger(spareSites)&&spareSites>0 ? Math.min(3,spareSites):0;
  return {status:'proposal',fingerprint,radius,buffer,stages,retained:retained.map(pos),
    batch:retained.length?[]:stages.flat().slice(0,budget)};
}
module.exports={plan};
