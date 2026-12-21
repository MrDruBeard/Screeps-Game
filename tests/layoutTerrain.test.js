const test=require('node:test');
const assert=require('node:assert/strict');
const {distanceTransform,floodFill}=require('../src/layoutTerrain');
test('distance transform measures diagonal clearance and boundaries',()=>{
 const d=distanceTransform((x,y)=>x===25&&y===25);
 assert.equal(d[25*50+25],0);assert.equal(d[26*50+26],1);assert.equal(d[28*50+28],3);assert.equal(d[50+1],1);
});
test('flood fill rejects disconnected regions and blocked origins',()=>{
 const walk=(x,y)=>x!==25;
 const r=floodFill({x:10,y:10},walk);
 assert.equal(r[10*50+24],1);assert.equal(r[10*50+26],0);
 assert.equal(floodFill({x:25,y:10},walk).some(Boolean),false);
});
