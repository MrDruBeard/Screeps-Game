// Pure layout scoring; no Game, Memory or construction side effects.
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
 const strategies=['near','shared','distributed'];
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
    const cost=d+(strategy==='shared'?-2*shared:strategy==='distributed'?-2*spacing:0);
    if(!best||cost<best.cost)best={p,cost};
   }
   if(!best)break;
   selected.push(best.p);used.add(key(best.p.x,best.p.y));
  }
  return {strategy,extensions:selected,score:selected.length===count?scoreExtensions(selected,origin,walkable,distance):{feasible:false}};
 });
}
module.exports={scoreExtensions,candidates};
