const test=require('node:test');
const assert=require('node:assert/strict');
const {renderRoom,renderNetwork}=require('../scripts/layout-visual-export');
const layout={terrainMap:'0'.repeat(2500),structures:[{type:'spawn',x:25,y:17},{type:'extension',x:24,y:17}],sources:[{x:10,y:10}]};
test('SVG preserves coordinates and Mermaid summarizes functional groups',()=>{
 assert.match(renderRoom(layout),/x="25.1" y="17.1"/);
 assert.match(renderNetwork(layout),/spawn -.-> extension/);
 assert.throws(()=>renderRoom({...layout,terrainMap:'bad'}));
});
