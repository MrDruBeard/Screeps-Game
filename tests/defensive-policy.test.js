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

test('unfinished discretionary objective survives economic suspension',()=>{
 const {selectObjective,canSpend}=require('../src/defensivePolicy');
 const structures=[{id:'a',hits:50000,hitsMax:1000000}];
 const previous={id:'a',tier:'routine',goal:100000};
 assert.deepEqual(selectObjective(structures,previous,3,'constrained',false),previous);
 assert.deepEqual(selectObjective(structures,previous,3,'surplus',false),previous);
 const room={memory:{defensiveObjective:previous,defensiveBudget:{enabled:false,balance:0}}};
 assert.equal(canSpend(room,1),false);
 room.memory.defensiveBudget={enabled:true,balance:10};
 for(const cost of [0,-1,NaN,Infinity])assert.equal(canSpend(room,cost),false);
 assert.equal(canSpend(room,10),true);
});

test('emergency preemption preserves unfinished reinforcement',()=>{
 const {selectObjective}=require('../src/defensivePolicy');
 const structures=[{id:'a',hits:90000,hitsMax:1000000},{id:'b',hits:5000,hitsMax:1000000}];
 const previous={id:'a',tier:'routine',goal:100000};
 const emergency=selectObjective(structures,previous,3,'surplus',false);
 assert.equal(emergency.id,'b');
 assert.equal(emergency.goal,20000);
 assert.deepEqual(emergency.suspended,previous);
 structures[1].hits=20000;
 assert.deepEqual(selectObjective(structures,emergency,3,'constrained',false),previous);
});

test('multiple repair actors cannot spend the same discretionary credits',()=>{
 const {canSpend,spend}=require('../src/defensivePolicy');
 const room={memory:{defensiveObjective:{tier:'routine'},defensiveBudget:{enabled:true,balance:12,spent:0}}};
 for(const cost of [10,2,1])if(canSpend(room,cost))spend(room,cost);
 assert.equal(room.memory.defensiveBudget.balance,0);
 assert.equal(room.memory.defensiveBudget.spent,12);
 assert.equal(canSpend(room,1),false);
});

test('ledger distinguishes cap loss and resets once per observed tick',()=>{
 const {accrue}=require('../src/defensivePolicy');
 const old={tick:10,enabled:true,balance:95,stock:1000,discretionaryTotal:42};
 const full=accrue(old,11,1200,true);
 assert.equal(full.balance,100);
 assert.equal(full.cappedCredit,15);
 assert.equal(accrue(full,11,1500,true),full);
 const paused=accrue(accrue(full,12,null,false),13,null,false);
 const resumed=accrue(paused,16,3000,true);
 assert.equal(resumed.balance,0);
 assert.equal(resumed.clearedCredit,100);
 assert.equal(resumed.cappedCredit,15);
 assert.equal(resumed.disabledTicks,2);
 assert.equal(resumed.observedTicks,4);
 assert.equal(resumed.discretionaryTotal,42);
});

test('reinforcement rotates away from legacy high goals and funds weak segments from new surplus only',()=>{
 const {selectObjective,accrue}=require('../src/defensivePolicy');
 const walls=[{id:'a',hits:42000,hitsMax:1000000},{id:'b',hits:10500,hitsMax:1000000}];
 const current={id:'a',tier:'routine',goal:100000};
 const next=selectObjective(walls,current,3,'surplus',false);
 assert.deepEqual(next,{id:'b',tier:'routine',goal:13000});
 walls[1].hits=900;
 assert.equal(selectObjective(walls,current,3,'surplus',false).tier,'emergency');
 const old=accrue(null,10,1000,true,0.40);
 assert.equal(accrue(old,11,1100,true,0.40).balance,40);
 assert.equal(accrue(old,11,1000,true,0.40).balance,0);
 assert.equal(accrue(old,11,1100,true,0.25).balance,25);
 assert.equal(accrue(old,11,1100,false,0.40).balance,0);
});
