const index=(x,y)=>y*50+x;
function neighbors(k){
 const x=k%50,y=Math.floor(k/50),out=[];
 for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
  if(!(dx||dy)||x+dx<0||x+dx>=50||y+dy<0||y+dy>=50)continue;
  out.push(index(x+dx,y+dy));
 }
 return out;
}
function distanceTransform(blocked){
 const result=new Int16Array(2500);result.fill(-1);
 const queue=[];
 for(let k=0;k<2500;k++)if(blocked(k%50,Math.floor(k/50))||k%50===0||k%50===49||k<50||k>=2450){result[k]=0;queue.push(k);}
 for(let i=0;i<queue.length;i++)for(const n of neighbors(queue[i]))if(result[n]===-1){result[n]=result[queue[i]]+1;queue.push(n);}
 return result;
}
function floodFill(origin,walkable){
 const reached=new Uint8Array(2500);
 if(!origin||!Number.isInteger(origin.x)||!Number.isInteger(origin.y)||origin.x<0||origin.x>=50||origin.y<0||origin.y>=50||!walkable(origin.x,origin.y))return reached;
 const start=index(origin.x,origin.y),queue=[start];reached[start]=1;
 for(let i=0;i<queue.length;i++)for(const n of neighbors(queue[i]))if(!reached[n]&&walkable(n%50,Math.floor(n/50))){reached[n]=1;queue.push(n);}
 return reached;
}
module.exports={distanceTransform,floodFill};
