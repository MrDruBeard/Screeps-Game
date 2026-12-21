// Pure offline candidate generator. No construction or Memory effects.
const key=p=>p.y*50+p.x;
function neighbors(p){
 const out=[];
 for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
  const x=p.x+dx,y=p.y+dy;
  if((dx||dy)&&x>0&&x<49&&y>0&&y<49)out.push({x,y});
 }
 return out;
}
// Four logistics structures sharing a single accessible service tile.
function hubPatterns(centers,buildable,walkable){
 const out=[];
 for(const service of centers){
  if(!walkable(service))continue;
  const tiles=neighbors(service).filter(buildable);
  if(tiles.length<4)continue;
  for(let i=0;i<tiles.length;i++){
   const positions=[tiles[i],tiles[(i+1)%tiles.length],tiles[(i+2)%tiles.length],tiles[(i+3)%tiles.length]];
   const reserved=new Set(positions.map(key));
   if(!neighbors(service).some(p=>!reserved.has(key(p))&&walkable(p)))continue;
   out.push({service,structures:['storage','terminal','factory','link'].map((type,j)=>({...positions[j],type})),reserved:[service,...positions]});
  }
 }
 return out;
}
// A link belongs to an energy endpoint, not necessarily the spawn cluster.
function endpointLinks(endpoints,buildable,walkable){
 return endpoints.map(endpoint=>{
  const candidates=neighbors(endpoint.service).filter(p=>buildable(p)&&neighbors(p).some(q=>walkable(q)&&key(q)===key(endpoint.service)));
  return {role:endpoint.role,service:endpoint.service,candidates:candidates.map(p=>({...p,type:'link'}))};
 });
}
// Two reagent labs and eight reaction labs, each within range two of both inputs.
function labPatterns(centers,buildable,walkable){
 const out=[],range=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
 for(const a of centers){
  if(!buildable(a))continue;
  for(const b of neighbors(a).filter(buildable)){
   if(key(b)<=key(a))continue;
   const pool=[];
   for(let x=a.x-2;x<=a.x+2;x++)for(let y=a.y-2;y<=a.y+2;y++){
    const p={x,y};
    if(x>0&&x<49&&y>0&&y<49&&key(p)!==key(a)&&key(p)!==key(b)&&range(p,b)<=2&&buildable(p))pool.push(p);
   }
   if(pool.length<8)continue;
   // Prefer a compact group with external service access.
   const outputs=pool.sort((p,q)=>range(p,a)+range(p,b)-range(q,a)-range(q,b)).slice(0,8);
   const labs=[a,b,...outputs],occupied=new Set(labs.map(key));
   if(!labs.every(p=>neighbors(p).some(q=>!occupied.has(key(q))&&walkable(q))))continue;
   out.push({inputs:[a,b],outputs,structures:labs.map(p=>({...p,type:'lab'})),reserved:labs});
  }
 }
 return out;
}
module.exports={hubPatterns,endpointLinks,labPatterns};
