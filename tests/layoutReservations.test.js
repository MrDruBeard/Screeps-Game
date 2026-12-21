const test=require('node:test');
const assert=require('node:assert/strict');
const {composeReservations}=require('../src/layoutReservations');
test('combine functional footprints without overlaps',()=>{
 const a={structures:[{x:10,y:10,type:'storage'}],service:{x:11,y:10}};
 const b={structures:[{x:12,y:10,type:'lab'}]};
 const r=composeReservations([a,b],()=>true,()=>true);
 assert.equal(r.length,3);assert.equal(r[1].blocking,false);
 assert.equal(composeReservations([a,a],()=>true,()=>true),null);
 assert.equal(composeReservations([a,b],()=>false,()=>true),null);
});
