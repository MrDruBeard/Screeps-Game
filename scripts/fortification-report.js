'use strict';
const {jobs}=require('../src/fortify');
const {preview}=require('../src/traffic');
// Walk from each exit using actual outer barriers only. Core shields must
// never mask a hole in the perimeter. Treat terrain roads as tunnels.
function outerAccess(layout){
  if(!/^[012]{2500}$/.test(layout.terrainMap)) return 'unknown';
  const blocked=Array.from(layout.terrainMap,c=>c==='1');
  const tile=s=>s.y*50+s.x;
  for(const s of layout.structures) if(s.type==='road') blocked[tile(s)]=false;
  for(const s of layout.structures){
    const i=tile(s);
    if(s.hits>0 && ((s.type==='constructedWall' && preview.walls.includes(i)) ||
       (s.type==='rampart' && preview.gates.includes(i) && s.isPublic===false))) blocked[i]=true;
  }
  const reachable=new Set();
  for(let i=0;i<2500;i++) if(!blocked[i] && (i<50 || i>=2450 || i%50===0 || i%50===49)) reachable.add(i);
  if(!reachable.size) return 'unknown';
  for(const i of reachable){
    if(preview.core.includes(i)) return 'open';
    for(const d of [-51,-50,-49,-1,1,49,50,51]){
      const j=i+d;
      if(j>=0 && j<2500 && Math.abs(j%50-i%50)<=1 && !blocked[j]) reachable.add(j);
    }
  }
  return 'closed';
}
function report(layout){
  const index=s=>s.y*50+s.x;
  const terrain=layout.terrainMap.split('').map(c=>['.','#','~'][c]);
  const current=terrain.slice(), difference=terrain.slice();
  const symbols={constructedWall:'W',rampart:'G',road:':',spawn:'S',tower:'T',extension:'E',container:'C'};
  for(const s of layout.structures) current[index(s)]=symbols[s.type]||'?';
  for(const s of layout.sources) current[index(s)]='M';
  current[index(layout.controller)]='U';
  const proposed=current.slice();
  const a={outerAccess:outerAccess(layout),privateShields:0,privateGates:0,core:0,roads:0,gates:0,walls:0,sites:0,minimum:null,ready:0,cost:0};
  for(const {i,type,group} of jobs(preview)){
    const match=s=>s.type===type && index(s)===i;
    const built=layout.structures.find(match),site=layout.sites.find(match);
    const road=type==='road';
    proposed[i]=road?'R':symbols[type];
    if(built){
      a[group]++;
      if(type==='rampart' && built.isPublic===false) a[group==='core'?'privateShields':'privateGates']++;
      if(built.hits<(road?built.hitsMax/2:10000)) difference[i]='-';
      else if(difference[i]!=='-') difference[i]='=';
    }else{
      if(site) a.sites++;
      const price=road?(terrain[i]==='~'?1500:300):1;
      a.cost+=site?Math.max(0,site.progressTotal-site.progress):price;
      if(!['-','!'].includes(difference[i])) difference[i]=site?'!':'+';
    }
    if(!road){
      if(built) a.minimum=Math.min(a.minimum??Infinity,built.hits);
      if(built && built.hits>=10000) a.ready++;
      a.cost+=Math.ceil(Math.max(0,10000-(built?built.hits:1))/100);
    }
  }
  const lines=arr=>Array.from({length:50},(_,y)=>arr.slice(y*50,y*50+50).join('')).join('\n');
  return {tick:layout.tick,current:lines(current),proposed:lines(proposed),difference:lines(difference),progress:a};
}
module.exports={report};
