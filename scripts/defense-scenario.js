'use strict';
// Offline sensitivity analysis only. All numerical policy choices are inputs.
const {review}=require('./perimeter-transition');
const {estimate}=require('./perimeter-feasibility');

function response({breached,essentialThreat,urgent,quiet,energy,capacity}) {
  const canRepair=Number.isSafeInteger(energy)&&Number.isSafeInteger(capacity)&&
    capacity>0&&energy<=capacity&&energy-10>=Math.ceil(capacity*0.8);
  return {
    simulateSafeMode:breached===true&&essentialThreat===true,
    allowRepair:quiet===true&&urgent===true&&breached===false&&essentialThreat===false&&canRepair
  };
}

function compare(layout,{minimumHits,damagePerTick,surplus,exposed=[]}) {
  if(![minimumHits,damagePerTick,surplus].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1e8)||
     minimumHits<1||!damagePerTick||!Array.isArray(exposed))throw Error('invalid scenario');
  const result=review(layout);
  if(result.status!=='advisory')return {status:'blocked',reason:result.reason};
  const p=result.proposal;
  const core=layout.structures.filter(s=>['spawn','tower'].includes(s.type));
  const key=q=>q.x+','+q.y;
  if(!core.some(s=>s.type==='tower')||core.some(s=>[...layout.structures,...layout.sites]
    .some(q=>q.type==='rampart'&&key(q)===key(s))))return {status:'blocked',reason:'requires unshielded core and tower'};
  const segments=p.stages.flat();
  const weak=new Set(exposed);
  if([...weak].some(k=>!segments.some(s=>key(s)===k)))throw Error('unknown exposure');
  const costs=estimate(p,{wallTarget:minimumHits,rampartTarget:minimumHits,
    availableEnergy:surplus,repairReserve:0});
  function scenario(shields){
    const floorEnergy=costs.totalEnergy+shields*(1+Math.ceil((minimumHits-1)/100));
    const ready=surplus>=floorEnergy;
    const extra=ready&&weak.size?Math.floor((surplus-floorEnergy)/weak.size):0;
    const hits=segments.map(s=>minimumHits+(weak.has(key(s))?extra*100:0));
    return {floorEnergy,ready,extraEnergyPerExposed:extra,
      decayEnergyPer100:costs.rampartDecayEnergyPer100Ticks+3*shields,
      weakestOuterTicks:ready?Math.ceil(Math.min(...hits)/damagePerTick):null,
      coreDelayTicks:ready?Math.ceil((shields?minimumHits:0)/damagePerTick):null};
  }
  return {status:'offline',tick:layout.tick,walls:costs.walls,gates:costs.gates,
    roads:p.accessRoads.length,roadEnergy:costs.roadConstruction,
    baseline:scenario(0),shielded:scenario(core.length)};
}
module.exports={compare,response};
