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
module.exports={composeReservations};
