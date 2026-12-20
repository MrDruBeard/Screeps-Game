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
module.exports={objectives,surplusBudget,repairBands,SURPLUS_SHARE};
