const test=require('node:test');
const assert=require('node:assert/strict');
const {roadNetwork}=require('../src/layoutRoadNetwork');
test('roads connect service targets without crossing reserved buildings',()=>{
 const r=roadNetwork({x:10,y:10},[{x:15,y:10},{x:15,y:12}],()=>2,[{x:12,y:10,blocking:true}]);
 assert.equal(r.routes.length,2);
 assert.ok(!r.roads.some(p=>p.x===12&&p.y===10));
 assert.ok(r.roads.some(p=>p.x===15&&p.y===12));
 assert.equal(roadNetwork({x:10,y:10},[{x:15,y:10}],p=>p.x===12?Infinity:2),null);
});
