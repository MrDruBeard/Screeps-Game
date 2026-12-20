'use strict';
const key = p => p.y*50+p.x;
const pos = i => ({x:i%50,y:Math.floor(i/50)});
const range = (a,b) => Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
function generate(layout) {
  if (!/^[012]{2500}$/.test(layout.terrainMap)) throw new Error('Unsupported terrain encoding');
  const spawn = layout.structures.find(s=>s.type==='spawn');
  if (!spawn) throw new Error('Missing spawn');
  const roads = new Set(layout.structures.filter(s=>s.type==='road').map(key));
  const blocked = new Set([...layout.structures.filter(s=>s.type!=='road'),
    ...(layout.sites||[]),...layout.sources,...(layout.minerals||[]),layout.controller].filter(Boolean).map(key));
  const targets = [...layout.sources.map(p=>({p,r:1})),{p:layout.controller,r:2}].filter(t=>t.p);
  const tiles = new Map(), unreachable = [];
  for (const {p,r} of targets) {
    const start=key(spawn), dist=Array(2500).fill(Infinity), prev=Array(2500).fill(-1), done=new Set();
    dist[start]=0;
    let end=-1;
    while (true) {
      let u=-1;
      for(let i=0;i<2500;i++) if(!done.has(i)&&dist[i]<Infinity&&(u<0||dist[i]<dist[u])) u=i;
      if(u<0) break;
      const a=pos(u);
      if(range(a,p)<=r){end=u;break;}
      done.add(u);
      for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){
        if(!dx&&!dy) continue;
        const x=a.x+dx,y=a.y+dy;
        if(x<1||x>48||y<1||y>48) continue;
        const v=key({x,y}), terrain=layout.terrainMap[v];
        if(blocked.has(v)||terrain==='1'||done.has(v)) continue;
        const cost=roads.has(v)?1:terrain==='2'?10:2;
        if(dist[u]+cost<dist[v]){dist[v]=dist[u]+cost;prev[v]=u;}
      }
    }
    if(end<0){unreachable.push(p);continue;}
    for(let i=end;i!==start;i=prev[i]) tiles.set(i,pos(i));
  }
  return {tiles:[...tiles.values()],unreachable};
}
module.exports={generate};
