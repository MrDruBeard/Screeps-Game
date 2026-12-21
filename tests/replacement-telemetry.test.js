const test=require('node:test');
const assert=require('node:assert/strict');
const {buildSummary}=require('../scripts/backup-telemetry');
test('replacement telemetry exports only bounded forecast fields',()=>{
 const memory={rooms:{W19N23:{economy:{samples:[{tick:100}]},economicPolicy:{lastEvaluationTick:100,forecast:{reserve:550,replacementShadow:{reserve:900,miner:{cost:550,spawnTicks:18},hauler:{cost:900,spawnTicks:54},minerLead:Infinity,deliveryLead:90,deliveryRisk:true,privateData:'secret'}}}}}};
 const result=buildSummary(memory,'test',Buffer.alloc(0)).rooms[0].replacementForecast;
 assert.deepEqual(result,{tick:100,activeReserve:550,candidateReserve:900,miner:{cost:550,spawnTicks:18},hauler:{cost:900,spawnTicks:54},minerLead:null,deliveryLead:90,miningRisk:false,deliveryRisk:true});
});
