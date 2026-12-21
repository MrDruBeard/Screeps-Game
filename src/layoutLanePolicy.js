// Offline scoring only; caller supplies legal neighboring moves and costs.
function chooseLaneMove(candidates){
 let best=null,bestScore=Infinity;
 for(const c of candidates){
  if(c.blocked||c.reserved||!Number.isFinite(c.remaining)||c.remaining<0)continue;
  const score=c.remaining+Math.max(0,c.congestion||0)+(c.directionMatch===false?1:0);
  if(score<bestScore){best=c;bestScore=score;}
 }
 return best;
}
module.exports={chooseLaneMove};
