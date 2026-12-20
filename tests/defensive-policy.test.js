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
