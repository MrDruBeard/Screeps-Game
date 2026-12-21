// Offline road network: incremental least-cost connection to existing network.
const key=p=>p.y*50+p.x;
const point=k=>({x:k%50,y:Math.floor(k/50)});
function roadNetwork(origin,targets,tileCost,reservations=[]){
 const blocked=new Set(reservations.filter(p=>p.blocking).map(key));
 const cost=k=>blocked.has(k)?Infinity:tileCost(point(k));
 const valid=p=>p&&Number.isInteger(p.x)&&Number.isInteger(p.y)&&p.x>0&&p.x<49&&p.y>0&&p.y<49;
 if(!valid(origin)||!Number.isFinite(cost(key(origin)))||cost(key(origin))<=0)return null;
 const roads=new Set([key(origin)]),routes=[];
 for(const target of targets){
  if(!valid(target))return null;
  const start=key(target);
  if(!Number.isFinite(cost(start))||cost(start)<=0)return null;
  const dist=new Float64Array(2500);dist.fill(Infinity);dist[start]=0;
  const prev=new Int32Array(2500);prev.fill(-1);
  const done=new Uint8Array(2500);
  let end=-1;
  for(let i=0;i<2500;i++){
   let k=-1,best=Infinity;
   for(let j=0;j<2500;j++)if(!done[j]&&dist[j]<best){best=dist[j];k=j;}
   if(k<0)break;
   if(roads.has(k)){end=k;break;}
   done[k]=1;const p=point(k);
   for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
    const q={x:p.x+dx,y:p.y+dy};
    if(!(dx||dy)||!valid(q))continue;
    const n=key(q),c=cost(n);
    if(!Number.isFinite(c)||c<=0||done[n])continue;
    if(best+c<dist[n]){dist[n]=best+c;prev[n]=k;}
   }
  }
  if(end<0)return null;
  const path=[];
  for(let k=end;k!==-1;k=prev[k]){roads.add(k);path.push(point(k));}
  routes.push({target,path,cost:dist[end]});
 }
 return {roads:[...roads].map(point),routes};
}
module.exports={roadNetwork};
