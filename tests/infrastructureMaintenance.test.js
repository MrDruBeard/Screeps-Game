const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const Game={time:100},moduleObject={exports:{}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/infrastructureMaintenance.js'),'utf8'),{Game,module:moduleObject});
const {credit,due}=moduleObject.exports;
function room(){return {name:'W19N23',controller:{my:true,ticksToDowngrade:10000},energyAvailable:800,energyCapacityAvailable:800,memory:{economicPolicy:{state:'surplus',lastEvaluationTick:Game.time,forecast:{reserve:0}}}};}
test('maintenance credit accrues once per tick, caps and clears immediately on unsafe conditions',()=>{
 const r=room();for(let i=0;i<15;i++){Game.time++;r.memory.economicPolicy.lastEvaluationTick=Game.time;assert.equal(credit(r).balance,Math.min(20,(i+1)*2));assert.equal(credit(r).balance,Math.min(20,(i+1)*2));}
 r.energyAvailable=400;assert.equal(credit(r).balance,0);
});
test('maintenance credit does not carry across unobserved ticks',()=>{
 const r=room();assert.equal(credit(r).balance,2);Game.time+=3;r.memory.economicPolicy.lastEvaluationTick=Game.time;assert.equal(credit(r).balance,2);
});
test('busy roads receive earlier preventive maintenance',()=>{
 const r=room(),road={structureType:'road',hits:500,hitsMax:1000,pos:{x:1,y:2}};
 assert.equal(due(road,r),false);r.memory.traffic={tiles:{'1:2':{hits:5,lastSeen:Game.time}}};assert.equal(due(road,r),true);
});
