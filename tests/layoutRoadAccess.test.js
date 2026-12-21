const test=require('node:test');
const assert=require('node:assert/strict');
const {roadAccess}=require('../src/layoutRoadAccess');
test('roadside extensions share service positions',()=>{
 const result=roadAccess([{x:10,y:9},{x:10,y:11}],[{x:9,y:10},{x:10,y:10},{x:11,y:10}],()=>true);
 assert.deepEqual(result,{roadside:2,multipleAccess:2,serviceTiles:3,sharedServiceTiles:3,deadEnds:2});
});
test('extension footprints cannot count as roads',()=>{
 assert.equal(roadAccess([{x:10,y:10},{x:11,y:10}],[{x:10,y:10}],()=>true).roadside,0);
});
