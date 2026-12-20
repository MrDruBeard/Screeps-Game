// Normal objectives are bounded by structure capacity at the point of use.
// Surplus reinforcement is budget-limited rather than HP-limited.
const levels={3:[10000,100000],4:[25000,100000],5:[50000,250000],6:[100000,500000],7:[250000,1000000],8:[500000,3000000]};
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
 const weakest=eligible.slice().sort((a,b)=>a.hits-b.hits||String(a.id).localeCompare(String(b.id)));
 const emergency=weakest.find(s=>s.hits<band(s).emergency.start);
 const current=previous&&eligible.find(s=>s.id===previous.id&&s.hits<previous.goal);
 if(emergency && (!current||previous.tier!=='emergency'))return {id:emergency.id,tier:'emergency',goal:band(emergency).emergency.stop};
 if(current && (previous.tier==='emergency'||(state==='surplus'&&!threat&&complete)))return previous;
 if(!complete||state!=='surplus'||threat)return null;
 const routine=weakest.find(s=>s.hits<band(s).routine.start);
 if(routine)return {id:routine.id,tier:'routine',goal:band(routine).routine.stop};
 const s=weakest[0];
 return s?{id:s.id,tier:'surplus',goal:Math.min(s.hitsMax,s.hits+band(s).surplusBatch)}:null;
}
module.exports={objectives,surplusBudget,repairBands,selectObjective,SURPLUS_SHARE};
