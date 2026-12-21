// Offline composition of functional groups. No live construction effects.
function composeReservations(groups,buildable,walkable){
 const used=new Set(),reservations=[];
 for(const group of groups){
  const structures=group.structures||[];
  const service=group.service?[group.service]:[];
  for(const [tiles,blocking] of [[structures,true],[service,false]]){
   for(const p of tiles){
    if(!Number.isInteger(p.x)||!Number.isInteger(p.y)||p.x<1||p.x>48||p.y<1||p.y>48)return null;
    const k=p.y*50+p.x;
    if(used.has(k)||!(blocking?buildable(p):walkable(p)))return null;
    used.add(k);reservations.push({...p,blocking});
   }
  }
 }
 return reservations;
}
const {floodFill}=require('./layoutTerrain');
function selectGroups(origin,options,buildable,walkable,limit=100){
 let evaluated=0,best=null;
 function visit(groups,depth){
  if(evaluated>=limit)return;
  if(depth<options.length){
   for(const group of options[depth]){
    if(evaluated>=limit)break;
    if(!composeReservations([...groups,group],buildable,walkable)){evaluated++;continue;}
    visit([...groups,group],depth+1);
   }
   return;
  }
  evaluated++;
  const reservations=composeReservations(groups,buildable,walkable);
  if(!reservations)return;
  const blocked=new Set(reservations.filter(p=>p.blocking).map(p=>p.y*50+p.x));
  const reached=floodFill(origin,(x,y)=>!blocked.has(y*50+x)&&walkable({x,y}));
  if(!reached[origin.y*50+origin.x])return;
  let score=0;
  for(const p of reservations){
   if(!p.blocking){if(!reached[p.y*50+p.x])return;continue;}
   let access=false;
   for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)if((dx||dy)&&reached[(p.y+dy)*50+p.x+dx])access=true;
   if(!access)return;
   score+=Math.max(Math.abs(p.x-origin.x),Math.abs(p.y-origin.y));
  }
  if(!best||score<best.score)best={groups,reservations,score};
 }
 visit([],0);
 return {best,evaluated};
}
module.exports={composeReservations,selectGroups};
