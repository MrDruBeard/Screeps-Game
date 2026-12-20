'use strict';
const {jobs}=require('../src/fortify');
const {preview}=require('../src/traffic');
function report(layout){
  const index=s=>s.y*50+s.x;
  const terrain=layout.terrainMap.split('').map(c=>['.','#','~'][c]);
  const current=terrain.slice(), difference=terrain.slice();
  const symbols={constructedWall:'W',rampart:'G',road:':',spawn:'S',tower:'T',extension:'E',container:'C'};
  for(const s of layout.structures) current[index(s)]=symbols[s.type]||'?';
  for(const s of layout.sources) current[index(s)]='M';
  current[index(layout.controller)]='U';
  const proposed=current.slice();
  const a={core:0,roads:0,gates:0,walls:0,sites:0,minimum:null,ready:0,cost:0};
  for(const {i,type,group} of jobs(preview)){
    const match=s=>s.type===type && index(s)===i;
    const built=layout.structures.find(match),site=layout.sites.find(match);
    const road=type==='road';
    proposed[i]=road?'R':symbols[type];
    if(built){
      a[group]++;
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
