'use strict';
const {review}=require('./perimeter-transition');
const {compare}=require('./defense-scenario');
const id=p=>50*p.y+p.x;
const edge=i=>i<50||i>=2450||i%50===0||i%50===49;
function flood(layout,starts,blocked){
  const dist=new Map();
  const open=i=>i>=0&&i<2500&&layout.terrainMap[i]!=='1'&&!blocked.has(i);
  for(const i of starts)if(open(i))dist.set(i,0);
  for(const [i,d] of dist)for(const step of [-51,-50,-49,-1,1,49,50,51]){
    const j=i+step;
    if(Math.abs(i%50-j%50)<=1&&open(j)&&!dist.has(j))dist.set(j,d+1);
  }
  return dist;
}
function replay(l,input){
  const r=review(l);
  if(!r.proposal)return {status:'blocked',reason:r.reason};
  const p=r.proposal, defender=l.creeps.find(q=>q.role==='defender');
  if(!defender||l.structures.some(q=>q.type==='road'&&l.terrainMap[id(q)]==='1'))
    return {status:'blocked',reason:'missing defender or terrain tunnel'};
  const exits=Array.from({length:2500},(_,i)=>i).filter(edge);
  const old=new Set(l.structures.filter(s=>s.type==='constructedWall').map(id));
  const obstacles=[...l.sources,l.controller,...(l.minerals||[]),...[...l.structures,...l.sites]
    .filter(q=>!['road','rampart','container','constructedWall'].includes(q.type))].map(id);
  const core=l.structures.filter(q=>['spawn','tower'].includes(q.type));
  const stages=[],barriers=new Set(),closed=new Set();
  function check(stage){
    const friendly=flood(l,[id(defender)],new Set([...old,...obstacles,...barriers]));
    const hostile=flood(l,exits,new Set([...old,...barriers,...closed]));
    const gateSteps=p.accessRoutes.map(a=>friendly.get(id(a.gate))??null);
    const workers=l.creeps.filter(q=>friendly.has(id(q))).length;
    const exposed=core.some(q=>hostile.has(id(q)));
    stages.push({stage,gateSteps,workers,exposed,
      exits:p.accessRoutes.filter(a=>friendly.has(id(a.path.at(-1)))).length});
  }
  check('existing');
  const conflicts=r.removalCandidates.filter(q=>q.roadConflict||q.gateConflict);
  for(const q of conflicts){old.delete(id(q));check('remove '+q.x+','+q.y);}
  check('access roads');
  for(const gate of p.stages[0]){closed.add(id(gate));check('private gate');}
  for(const wall of p.stages[1]){barriers.add(id(wall));check('wall');}
  const final=stages.at(-1);
  const accessible=stages.every(s=>s.workers===l.creeps.length&&s.exits>=stages[0].exits)&&
    final.exits===p.accessRoutes.length&&final.gateSteps.every(n=>n!==null);
  return {status:'offline',activationHold:true,remaining:old.size,conflicts,stages,accessible,
    costs:compare(l,input),preview:{tick:l.tick,walls:p.stages[1].map(id),
      gates:p.stages[0].map(id),roads:p.accessRoads.map(id),core:core.map(id),conflicts:conflicts.map(id)}};
}
module.exports={replay};
