'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {estimate}=require('../scripts/perimeter-feasibility');
test('costs include initial repair and preserve reserves',()=>{
 const p={status:'proposal',stages:[[{},{}],[{},{},{}]],retained:[]};
 const r=estimate(p,{wallTarget:10001,rampartTarget:5001,availableEnergy:500,repairReserve:100});
 assert.equal(r.construction,5);
 assert.equal(r.initialRepair,400);
 assert.equal(r.affordable,false);
 assert.equal(r.rampartDecayEnergyPer100Ticks,6);
});
test('blocked plans and invalid inputs',()=>{
 const o={wallTarget:1,rampartTarget:1,availableEnergy:0,repairReserve:0};
 assert.deepEqual(estimate({status:'blocked'},o),{status:'blocked'});
 assert.throws(()=>estimate({status:'blocked'},{...o,wallTarget:-1}));
});

test('road construction includes terrain cost',()=>{
 const p={status:'proposal',stages:[[],[]],retained:[],accessRoads:[{terrain:'plain'},{terrain:'swamp'}]};
 const r=estimate(p,{wallTarget:1,rampartTarget:1,availableEnergy:1800,repairReserve:0});
 assert.equal(r.construction,1800);
 assert.equal(r.affordable,true);
});
