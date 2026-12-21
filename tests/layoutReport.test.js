const test=require('node:test');
const assert=require('node:assert/strict');
const {report}=require('../scripts/layout-report');
test('report retains existing geometry and exports candidate footprints',()=>{
 const layout={terrainMap:'0'.repeat(2500),structures:[{type:'spawn',x:25,y:25},{type:'extension',x:23,y:23}],sites:[],sources:[],controller:{x:40,y:40}};
 const results=report(layout,6);
 assert.equal(results[0].geometry,layout);
 for(const r of results.slice(1)){
  assert.equal(r.geometry.structures.filter(p=>p.type==='extension').length,0);
  assert.equal(r.geometry.sites.filter(p=>p.type==='extension').length,r.extensionCount);
  assert.equal(r.geometry.structures[0].type,'spawn');
 }
});
