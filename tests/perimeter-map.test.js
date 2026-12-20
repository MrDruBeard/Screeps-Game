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

test('open terrain yields a proposal with consistent map counts',()=>{
 const layout={tick:2,terrainMap:'0'.repeat(2500),structures:[{type:'spawn',x:25,y:25},{type:'constructedWall',x:5,y:5}],sources:[{x:20,y:25}],controller:{x:30,y:25},creeps:[],sites:[]};
 const r=report(layout,'W19N23');
 assert.equal(r.status,'advisory');
 assert.deepEqual(r.accessRoutes.map(a=>a.neighbor),['W19N24','W18N23','W19N22','W20N23']);
 assert.equal(r.gates,4);
 assert.equal(r.removals,1);
 assert.equal(r.activationHold,true);
 assert.equal(r.accessRoutes.length,4);
 assert.ok(r.accessRoads>0);
 assert.ok(r.proposed.includes('R'));
 assert.equal(r.difference.split('\n')[5][5],'-');
 assert.ok(['.','R'].includes(r.proposed.split('\n')[5][5]));
 assert.equal((r.difference.match(/\+/g)||[]).length,r.newWalls);
 assert.equal((r.proposed.match(/G/g)||[]).length,4);
});
