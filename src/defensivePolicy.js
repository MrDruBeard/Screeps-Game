// Normal objectives are bounded by structure capacity at the point of use.
// Surplus reinforcement is budget-limited rather than HP-limited.
const levels={3:[10000,100000],4:[25000,250000],5:[50000,250000],6:[100000,500000],7:[250000,1000000],8:[500000,3000000]};
const SURPLUS_SHARE=0.10;
function objectives(level,state,threat=false){
 const [minimum,normal]=levels[level]||[3000,10000];
 return {minimum,normal,discretionary:state==='surplus'&&!threat,surplusShare:SURPLUS_SHARE};
}
function surplusBudget(availableSurplus,state,threat=false){
 return state==='surplus'&&!threat?Math.floor(Math.max(0,availableSurplus)*SURPLUS_SHARE):0;
}
function repairBands(level,state,threat=false,hitsMax=Infinity){
 const {minimum,normal}=objectives(level,state,threat);
 const cap=n=>Math.min(hitsMax,n);
 return {emergency:{start:cap(minimum),stop:cap(minimum*2)},
 routine:{start:cap(Math.floor(normal*0.8)),stop:cap(normal)},
 surplusBatch:Math.max(25000,Math.floor(normal*0.25))};
}
// Persist one bounded objective per room; completed or missing targets are discarded.
function selectObjective(structures, previous, level, state, threat, complete=true){
 const eligible=structures.filter(s=>s.hits>0&&s.hits<s.hitsMax);
 const band=s=>repairBands(level,state,threat,s.hitsMax);
 const weakest=eligible.slice().sort((a,b)=>a.hits-b.hits);
 const emergency=weakest.find(s=>s.hits<band(s).emergency.start);
 const current=previous&&eligible.find(s=>s.id===previous.id&&s.hits<previous.goal);
 if(emergency && (!current || previous.tier!=='emergency' ||
    current.hits>=band(current).emergency.start || (emergency.hits<1000 && current.hits>=1000))) {
  const suspended=current&&previous.tier!=='emergency'?previous:previous?.suspended;
  return {id:emergency.id,tier:'emergency',goal:band(emergency).emergency.stop,...(suspended?{suspended}: {})};
 }
 // Even reinforcement in small steps. Suspend the old long-running objective
 // when it pulls ahead of the weakest segment. Emergency goals stay intact.
 const step=Math.floor(objectives(level,state).minimum/4);
 const rotate=current && complete && !threat && state==='surplus' &&
   previous.tier!=='emergency' && current.hits>=weakest[0].hits+step;
 if(current && !rotate && !(previous.tier==='surplus' && weakest.some(s=>s.hits<band(s).routine.start)))return previous;
 const suspended=previous?.suspended;
 if(suspended&&eligible.some(s=>s.id===suspended.id&&s.hits<suspended.goal))return suspended;
 if(!complete||state!=='surplus'||threat)return null;
 // Stable footprint order prefers core ramparts for equally weak segments.
 const routine=weakest.find(s=>s.hits<band(s).routine.start);
 if(routine)return {id:routine.id,tier:'routine',goal:Math.min(band(routine).routine.stop,routine.hits+step)};
 const s=weakest[0];
 return s?{id:s.id,tier:'surplus',goal:Math.min(s.hitsMax,s.hits+Math.min(step,band(s).surplusBatch))}:null;
}
// Accrue only from newly observed positive surplus flow, never from repeated stock.
function accrue(previous,tick,stock,enabled,share=SURPLUS_SHARE){
 const p=previous||{};
 if(p.tick===tick)return p;
 const valid=Number.isFinite(stock)&&stock>=0;
 const continuous=enabled&&p.enabled&&p.tick===tick-1&&valid&&Number.isFinite(p.stock);
 const credit=continuous?Math.max(0,stock-p.stock)*(share===0.4||share===0.25?share:SURPLUS_SHARE):0;
 const balance=Math.max(0,p.balance||0);
 const available=balance+credit;
 return {tick,discretionaryTotal:p.discretionaryTotal||0,emergencyTotal:p.emergencyTotal||0,
   observedTicks:(p.observedTicks||0)+1,
   disabledTicks:(p.disabledTicks||0)+(enabled?0:1),
   cappedCredit:(p.cappedCredit||0)+(enabled?Math.max(0,available-100):0),
   clearedCredit:(p.clearedCredit||0)+(enabled?0:balance),
   stock:valid?stock:null,enabled:!!enabled,balance:enabled?Math.min(100,available):0,spent:0};
}
function canSpend(room,cost){
 const o=room.memory.defensiveObjective,b=room.memory.defensiveBudget;
 return Number.isFinite(cost)&&cost>0&&!!o&&(o.tier==='emergency'||(b&&b.enabled&&b.balance>=cost));
}
function spend(room,cost){
 const o=room.memory.defensiveObjective,b=room.memory.defensiveBudget;
 if(!o || !b)return;
 if(o.tier!=='emergency')b.balance=Math.max(0,b.balance-cost);
 b.spent+=cost;
 const key=o.tier==='emergency'?'emergencyTotal':'discretionaryTotal';
 b[key]=(b[key]||0)+cost;
}
// Count each local unit once regardless of haul distance or internal transfers.
function stock(room,structures){
 const sum=items=>items.reduce((n,item)=>n+(item.store?.[RESOURCE_ENERGY]||0),0);
 return sum(structures.filter(s=>s.my||s.structureType==='container'))+
   sum(room.find(FIND_MY_CREEPS))+
   room.find(FIND_DROPPED_RESOURCES).reduce((n,d)=>n+(d.resourceType===RESOURCE_ENERGY?d.amount:0),0);
}
function repairCost(creep,target){
 return Math.min(creep.getActiveBodyparts(WORK),creep.store[RESOURCE_ENERGY]||0,
   Math.ceil((target.hitsMax-target.hits)/REPAIR_POWER));
}
module.exports={stock,repairCost,accrue,canSpend,spend,objectives,surplusBudget,repairBands,selectObjective,SURPLUS_SHARE};
