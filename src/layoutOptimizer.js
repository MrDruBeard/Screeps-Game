// Pure layout scoring; no Game, Memory or construction side effects.
const {distanceTransform,floodFill}=require('./layoutTerrain');
const key=(x,y)=>y*50+x;
function adjacent(p) {
 const out=[];
 for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
  const x=p.x+dx,y=p.y+dy;
  if((dx||dy)&&x>0&&x<49&&y>0&&y<49)out.push({x,y});
 }
 return out;
}
// distance must return actual modeled travel cost, Infinity for inaccessible tiles.
function scoreExtensions(extensions, origin, walkable, distance) {
 const blocked=new Set(extensions.map(p=>key(p.x,p.y)));
 const positions=new Map();
 for(let i=0;i<extensions.length;i++)for(const p of adjacent(extensions[i])){
  const k=key(p.x,p.y);
  if(blocked.has(k)||!walkable(p))continue;
  if(!positions.has(k))positions.set(k,{p,targets:[]});
  positions.get(k).targets.push(i);
 }
 const remaining=new Set(extensions.map((_,i)=>i));
 let current=origin,travel=0,stops=0;
 while(remaining.size){
  let best=null;
  for(const {p,targets} of positions.values()){
   const covered=targets.filter(i=>remaining.has(i));
   if(!covered.length)continue;
   const cost=distance(current,p);
   if(!Number.isFinite(cost)||cost<0)continue;
   const ratio=(cost+1)/covered.length;
   if(!best||ratio<best.ratio)best={p,covered,cost,ratio};
  }
  if(!best)return {feasible:false,travel:null,stops:null,transfers:extensions.length};
  travel+=best.cost;stops++;current=best.p;
  for(const i of best.covered)remaining.delete(i);
 }
 const back=distance(current,origin);
 if(!Number.isFinite(back)||back<0)return {feasible:false,travel:null,stops:null,transfers:extensions.length};
 return {feasible:true,travel:travel+back,stops,transfers:extensions.length};
}
// Deterministic bounded candidate generation. Caller supplies terrain and reserved tiles.
function candidates(tiles, origin, count, buildable, walkable, distance) {
 const pool=tiles.filter(buildable).filter(p=>Number.isFinite(distance(origin,p)));
 const strategies=['near','shared','distributed','connected'];
 const clearance=distanceTransform((x,y)=>!walkable({x,y}));
 return strategies.map(strategy=>{
  const selected=[], used=new Set();
  while(selected.length<count){
   let best=null;
   for(const p of pool){
    if(used.has(key(p.x,p.y)))continue;
    const access=adjacent(p).filter(q=>walkable(q)&&!used.has(key(q.x,q.y)));
    if(!access.length)continue;
    const shared=access.reduce((n,q)=>n+selected.filter(s=>Math.max(Math.abs(s.x-q.x),Math.abs(s.y-q.y))===1).length,0);
    const d=distance(origin,p);
    const spacing=selected.length?Math.min(...selected.map(s=>Math.max(Math.abs(s.x-p.x),Math.abs(s.y-p.y)))):0;
    const cost=d+(strategy==='shared'?-2*shared:strategy==='distributed'?-2*spacing:strategy==='connected'?-Math.min(4,clearance[key(p.x,p.y)]):0);
    if(strategy==='connected'&&best&&cost>=best.cost)continue;
    if(strategy==='connected'){
     const blocked=new Set(used);blocked.add(key(p.x,p.y));
     const reached=floodFill(origin,(x,y)=>!blocked.has(key(x,y))&&walkable({x,y}));
     if(!adjacent(origin).some(q=>reached[key(q.x,q.y)]))continue;
     if(![...selected,p].every(s=>adjacent(s).some(q=>reached[key(q.x,q.y)])))continue;
    }
    if(!best||cost<best.cost)best={p,cost};
   }
   if(!best)break;
   selected.push(best.p);used.add(key(best.p.x,best.p.y));
  }
  return {strategy,extensions:selected,score:selected.length===count?scoreExtensions(selected,origin,walkable,distance):{feasible:false}};
 });
}
// Bounded room-grid shortest paths. Cache per origin within one immutable layout.
// Tile cost is movement ticks for the modeled body; Infinity blocks a tile.
function pathCosts(tileCost) {
 const cache=new Map();
 return (from,to)=>{
  const start=key(from.x,from.y),end=key(to.x,to.y);
  if(!Number.isFinite(tileCost(from))||!Number.isFinite(tileCost(to)))return Infinity;
  if(!cache.has(start)){
   const dist=new Float64Array(2500);dist.fill(Infinity);dist[start]=0;
   const heap=[];
   function push(v){let i=heap.length;heap.push(v);while(i){const p=(i-1)>>1;if(heap[p][0]<=v[0])break;heap[i]=heap[p];i=p;}heap[i]=v;}
   function pop(){const top=heap[0],last=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let c=i*2+1;if(c+1<heap.length&&heap[c+1][0]<heap[c][0])c++;if(heap[c][0]>=last[0])break;heap[i]=heap[c];i=c;}heap[i]=last;}return top;}
   push([0,start]);
   while(heap.length){
    const [d,k]=pop();if(d!==dist[k])continue;
    for(const p of adjacent({x:k%50,y:Math.floor(k/50)})){
     const cost=tileCost(p);if(!Number.isFinite(cost)||cost<=0)continue;
     const n=key(p.x,p.y),next=d+cost;
     if(next<dist[n]){dist[n]=next;push([next,n]);}
    }
   }
   cache.set(start,dist);
  }
  return cache.get(start)[end];
 };
}
function evaluateLayout(extensions,origin,tileCost){
 const occupied=new Set(extensions.map(p=>key(p.x,p.y)));
 const cost=p=>occupied.has(key(p.x,p.y))?Infinity:tileCost(p);
 return scoreExtensions(extensions,origin,p=>Number.isFinite(cost(p)),pathCosts(cost));
}
// Offline captured-room adapter. Existing extensions may be relocated in the model,
// but all other buildings, roads and natural objects retain their footprints.
function compareCapturedRoom(layout,count=60,reservations=[]){
 if(typeof layout.terrainMap!=='string'||layout.terrainMap.length!==2500||!Number.isInteger(count)||count<1||count>60)return null;
 const all=[...layout.structures,...(layout.sites||[])];
 const hub=all.find(s=>s.type==='storage')||all.find(s=>s.type==='spawn');
 if(!hub)return null;
 const roads=new Set(all.filter(s=>s.type==='road').map(p=>key(p.x,p.y)));
 const occupied=new Set(all.filter(s=>s.type!=='extension').map(p=>key(p.x,p.y)));
 for(const p of reservations)occupied.add(key(p.x,p.y));
 const obstacles=new Set(all.filter(s=>!['extension','road','container','rampart'].includes(s.type)).map(p=>key(p.x,p.y)));
 for(const p of [...layout.sources,...(layout.minerals||[]),layout.controller].filter(Boolean)){occupied.add(key(p.x,p.y));obstacles.add(key(p.x,p.y));}
 for(const p of reservations)if(p.blocking)obstacles.add(key(p.x,p.y));
 const cost=p=>{const k=key(p.x,p.y),t=Number(layout.terrainMap[k]);return obstacles.has(k)||(t&1)?Infinity:roads.has(k)?1:(t&2)?5:2;};
 const origin=adjacent(hub).filter(p=>Number.isFinite(cost(p))).sort((a,b)=>cost(a)-cost(b))[0];
 if(!origin)return null;
 const tiles=[];
 for(let x=Math.max(2,hub.x-10);x<=Math.min(47,hub.x+10);x++)for(let y=Math.max(2,hub.y-10);y<=Math.min(47,hub.y+10);y++)tiles.push({x,y});
 const distance=pathCosts(cost);
 const buildable=p=>key(p.x,p.y)!==key(origin.x,origin.y)&&!occupied.has(key(p.x,p.y))&&Number.isFinite(cost(p));
 const alternatives=candidates(tiles,origin,count,buildable,p=>Number.isFinite(cost(p)),distance).map(c=>({...c,score:c.extensions.length===count?evaluateLayout(c.extensions,origin,cost):{feasible:false}}));
 const existing=all.filter(s=>s.type==='extension');
 const incumbent={strategy:'existing',extensions:existing,score:evaluateLayout(existing,origin,cost)};
 const eligible=[...(existing.length===count?[incumbent]:[]),...alternatives].filter(c=>c.score.feasible);
 eligible.sort((a,b)=>a.score.travel-b.score.travel||a.score.stops-b.score.stops);
 return {origin,existing:incumbent,alternatives,best:eligible[0]||null};
}
module.exports={scoreExtensions,candidates,pathCosts,evaluateLayout,compareCapturedRoom};
