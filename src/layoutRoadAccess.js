const key=p=>p.y*50+p.x;
function adjacent(p){
 const out=[];
 for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
  const x=p.x+dx,y=p.y+dy;
  if((dx||dy)&&x>0&&x<49&&y>0&&y<49)out.push({x,y});
 }
 return out;
}
function roadAccess(extensions,roads,walkable){
 const occupied=new Set(extensions.map(key));
 const roadKeys=new Set(roads.filter(p=>walkable(p)&&!occupied.has(key(p))).map(key));
 const stops=new Map();
 let roadside=0,multipleAccess=0;
 for(const e of extensions){
  const access=adjacent(e).filter(p=>roadKeys.has(key(p)));
  if(access.length)roadside++;
  if(access.length>1)multipleAccess++;
  for(const p of access)stops.set(key(p),(stops.get(key(p))||0)+1);
 }
 let deadEnds=0;
 for(const k of roadKeys)if(adjacent({x:k%50,y:Math.floor(k/50)}).filter(p=>roadKeys.has(key(p))).length<=1)deadEnds++;
 return {roadside,multipleAccess,serviceTiles:stops.size,sharedServiceTiles:[...stops.values()].filter(n=>n>1).length,deadEnds};
}
module.exports={roadAccess};
