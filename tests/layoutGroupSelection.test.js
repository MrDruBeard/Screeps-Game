const test=require('node:test');
const assert=require('node:assert/strict');
const {selectGroups}=require('../src/layoutReservations');
test('reject disconnected groups and choose reachable alternative',()=>{
 const origin={x:10,y:10},a={structures:[{x:30,y:30}]},b={structures:[{x:12,y:12}]};
 const result=selectGroups(origin,[[a,b]],()=>true,p=>p.x<20);
 assert.equal(result.best.groups[0],b);
 assert.equal(selectGroups(origin,[[a,b]],()=>true,p=>p.x<20,1).best,null);
});
