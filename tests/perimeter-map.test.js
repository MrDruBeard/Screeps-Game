'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {report}=require('../scripts/perimeter-map');
test('blocked geometry still produces current map without invented proposal',()=>{
 const layout={tick:1,terrainMap:'0'.repeat(2500),structures:[{type:'spawn',x:1,y:1},{type:'constructedWall',x:10,y:10}],sources:[{x:15,y:15}],controller:{x:20,y:20},creeps:[],sites:[]};
 const r=report(layout);
 assert.equal(r.status,'blocked');
 assert.equal(r.current.split('\n').length,50);
 assert.ok(r.current.split('\n').every(l=>l.length===50));
 assert.equal(r.current.split('\n')[10][10],'W');
 assert.equal(r.proposed,undefined);
});
