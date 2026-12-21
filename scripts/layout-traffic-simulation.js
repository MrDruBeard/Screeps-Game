// Offline discrete-tick baseline; no Screeps credentials or Memory required.
function simulate({length=12,lanes=1,agents=12,ticks=200}={}){
 if(!Number.isInteger(length)||length<2||![1,2].includes(lanes)||!Number.isInteger(agents)||agents<1||!Number.isInteger(ticks)||ticks<1)throw Error('invalid scenario');
 const active=[],pending=Array.from({length:agents},(_,id)=>({id,dir:id%2? -1:1}));
 let completed=0,blocked=0,steps=0,elapsed=0;
 for(let tick=0;tick<ticks;tick++){
  elapsed=tick+1;
  const occupied=new Set(active.map(a=>a.lane+':'+a.pos));
  for(let i=0;i<pending.length;){
   const a=pending[i],lane=lanes===2&&a.dir<0?1:0,pos=a.dir>0?0:length-1,k=lane+':'+pos;
   if(occupied.has(k)){i++;continue;}
   active.push({...a,lane,pos});occupied.add(k);pending.splice(i,1);
  }
  const next=[];
  for(const a of active){
   const pos=a.pos+a.dir;
   if(pos<0||pos>=length){completed++;continue;}
   const k=a.lane+':'+pos;
   if(occupied.has(k)){blocked++;next.push(a);continue;}
   occupied.add(k);steps++;next.push({...a,pos});
  }
  active.splice(0,active.length,...next);
  if(completed===agents)break;
 }
 return {length,lanes,agents,completed,blocked,steps,elapsed,unfinished:agents-completed};
}
if(require.main===module)console.log(JSON.stringify([simulate({lanes:1}),simulate({lanes:2})],null,2));
module.exports={simulate};
