'use strict';
// Advisory energy estimates only; no game intents.
function estimate(proposal, {wallTarget, rampartTarget, availableEnergy, repairReserve}) {
  for (const n of [wallTarget,rampartTarget,availableEnergy,repairReserve])
    if (!Number.isSafeInteger(n)||n<0) throw Error('invalid energy or durability input');
  if (proposal.status !== 'proposal') return {status:'blocked'};
  const gates=proposal.stages[0].length, walls=proposal.stages[1].length;
  const construction=(gates+walls)*1;
  const initialRepair=gates*Math.ceil(Math.max(0,rampartTarget-1)/100)+walls*Math.ceil(Math.max(0,wallTarget-1)/100);
  const spendable=Math.max(0,availableEnergy-repairReserve);
  return {status:'advisory',gates,walls,construction,initialRepair,
    totalEnergy:construction+initialRepair,spendable,
    affordable:spendable>=construction+initialRepair,
    rampartDecayEnergyPer100Ticks:gates*3,
    retainedUnverified:proposal.retained.length};
}
module.exports={estimate};
