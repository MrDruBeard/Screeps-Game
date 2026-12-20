const test=require('node:test');
const assert=require('node:assert/strict');
const {repairBands,surplusBudget}=require('../src/defensivePolicy');
test('RCL3 repair bands prevent decay churn',()=>{
 const b=repairBands(3,'surplus');
 assert.deepEqual(b.emergency,{start:10000,stop:20000});
 assert.deepEqual(b.routine,{start:80000,stop:100000});
 assert.equal(b.surplusBatch,25000);
});
test('repair bands respect structure capacity',()=>{
 const b=repairBands(3,'surplus',false,15000);
 assert.equal(b.emergency.stop,15000);
 assert.equal(b.routine.stop,15000);
});
test('surplus reinforcement is limited by energy and economic state',()=>{
 assert.equal(surplusBudget(10000,'surplus'),1000);
 assert.equal(surplusBudget(10000,'constrained'),0);
 assert.equal(surplusBudget(10000,'surplus',true),0);
 assert.equal(surplusBudget(-100,'surplus'),0);
});

test('shared credits accrue only once from new surplus and reset in shortage',()=>{
 const {accrue,canSpend,spend}=require('../src/defensivePolicy');
 let b=accrue(null,1,1000,true);
 b=accrue(b,2,1200,true);
 assert.equal(b.balance,20);
 assert.equal(accrue(b,2,1200,true).balance,20);
 const room={memory:{defensiveObjective:{tier:'routine'},defensiveBudget:b}};
 assert.equal(canSpend(room,10),true);
 spend(room,10);
 assert.equal(b.balance,10);
 assert.equal(b.spent,10);
 assert.equal(canSpend(room,11),false);
 assert.equal(accrue(b,3,1200,false).balance,0);
 room.memory.defensiveObjective.tier='emergency';
 assert.equal(canSpend(room,100),true);
});
