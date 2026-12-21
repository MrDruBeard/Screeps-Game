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
module.exports={hubPatterns};
